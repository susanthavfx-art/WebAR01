import { sampleKeyframes } from "../lib/timeline";
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  AlertTriangle,
  Aperture,
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  CircleStop,
  Download,
  HelpCircle,
  LoaderCircle,
  Minus,
  Plus,
  Rotate3d,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { IconButton, Logo } from "./UI";
import { CardOverlay, LessonCardSheet, positionCards } from "./LessonCards";
import { ActionBar } from "./ModelActions";
import JoystickDock from "./MovementJoystick";
import VideoSoundControls from "./VideoSoundControls";
import SceneMusic from "./SceneMusic";
import {
  addLights,
  applyObjectTransform,
  createAsset,
  disposeGroup,
  tickModel,
} from "../lib/assets";
import {
  actionOffsets,
  playAction,
  setIdleClip,
  stopAllSounds,
  updateJoystickMovement,
  validIdleClip,
} from "../lib/model-actions";
import { loadCollectionFromLocation } from "../lib/workspace";
import { resolveResourceUrl } from "../lib/local-files";
import { APP_BASE } from "../lib/deployment";
import {
  findTheme,
  startParticleOverlay,
  drawThemeFrame,
  drawBanner,
  drawBranding,
} from "../lib/photobooth";

function LoadingScreen() {
  return (
    <main className="library-boot">
      <Logo full />
      <LoaderCircle size={26} className="spin" />
      <p>Opening AR camera…</p>
    </main>
  );
}

function ErrorScreen({ message }) {
  return (
    <main className="viewer-page">
      <header className="viewer-header">
        <a href={APP_BASE} aria-label="WonderLab Studio">
          <Logo small />
        </a>
      </header>
      <div className="viewer-error-box">
        <AlertTriangle size={30} />
        <h1>Could not open this AR link</h1>
        <p>{message}</p>
        <a className="button primary" href={APP_BASE}>
          Back to Studio
        </a>
      </div>
    </main>
  );
}

export default function CollectionViewer() {
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    loadCollectionFromLocation()
      .then((collection) => active && setResult({ collection }))
      .catch(
        (error) =>
          active &&
          setResult({
            error: error?.message || "This AR collection could not be opened.",
          }),
      );
    return () => {
      active = false;
    };
  }, []);

  if (!result) return <LoadingScreen />;
  if (result.error) return <ErrorScreen message={result.error} />;
  return <CollectionExperience collection={result.collection} />;
}

function photoboothConfig(collection) {
  const pb = collection.photobooth;
  if (pb?.enabled) {
    const theme = findTheme(pb.theme);
    return { theme, branding: pb.branding || {} };
  }
  // Fallback detection: even without explicit photobooth settings, a scene
  // built for a wall marker (or containing the Christmas tree prop) is a
  // photobooth. Without this, the AR "Size" defaults to 1× and life-size
  // props come out tiny (~1 ft) instead of ~6 ft next to a person.
  const looksLikeBooth = collection.cards.some(
    (card) =>
      card.scene?.markerOrientation === "wall" ||
      card.scene?.objects?.some((o) => o.assetId === "prim:christmas-tree"),
  );
  if (looksLikeBooth) {
    return { theme: findTheme("christmas"), branding: {} };
  }
  return null;
}

// MindAR normalises the marker so 1 AR unit = 1 printed marker-width. The
// studio marker plane is STUDIO_MARKER_UNITS across, so studio content is
// mapped into AR with  groupScale = uiSize / STUDIO_MARKER_UNITS.
// A life-size photobooth prop (~6 ft next to a person) needs uiSize ≈ 5–6.
export const STUDIO_MARKER_UNITS = 5.2;
const PHOTOBOOTH_DEFAULT_SCALE = 5;

// The AR group is rotated so studio content sits on the marker plane.
// "front" stands the model up on the marker (what the studio preview shows);
// "top" lays it back, which is what you want when the printed card lies flat
// on a table and the camera looks down at it.
function groupRotationX(card, viewMode) {
  const standing = card?.scene?.markerOrientation === "wall" ? 0 : Math.PI / 2;
  if (viewMode !== "top") return standing;
  return standing === 0 ? Math.PI / 2 : 0;
}

function CollectionExperience({ collection }) {
  const booth = photoboothConfig(collection);
  const isPhotobooth = !!booth;
  const theme = booth?.theme;
  const branding = booth?.branding;
  const [mode, setMode] = useState(() =>
    // QR scans land on the learning page first. Teacher draft previews can
    // jump straight into the camera.
    collection.isDraft && collection.autoStartCamera ? "ar" : "intro",
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState("");
  const [ready, setReady] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [openCard, setOpenCard] = useState(null);
  const [tips, setTips] = useState(false);
  // A photobooth starts objects large (≈ a person's height) so the first frame
  // already looks like a 6 ft booth; fine-tune with the Size control.
  const [scale, setScale] = useState(() =>
    isPhotobooth ? PHOTOBOOTH_DEFAULT_SCALE : 1,
  );
  const [looping, setLooping] = useState({});
  const [soundError, setSoundError] = useState("");
  const [photoMode, setPhotoMode] = useState(isPhotobooth);
  // "front" = model stands on the card, "top" = model lies back (top view).
  const [viewMode, setViewMode] = useState("front");
  const viewModeRef = useRef("front");
  viewModeRef.current = viewMode;
  const [captureFlash, setCaptureFlash] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [videoRecording, setVideoRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [capturedVideo, setCapturedVideo] = useState(null);

  const cameraHost = useRef(null);
  const runtime = useRef(null);
  const arCards = useRef({});
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const photoModeRef = useRef(photoMode);
  photoModeRef.current = photoMode;
  const overlayCanvasRef = useRef(null);
  const captureRequestRef = useRef(0);
  const brandingLogoRef = useRef(null);
  // Video recording pipeline refs (kept outside React render loop).
  const videoRecorderRef = useRef(null);
  const recordCanvasRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordTimerRef = useRef(null);

  // Preload the company logo for the branding overlay (async, cached).
  useEffect(() => {
    brandingLogoRef.current = null;
    if (!branding?.logo) return;
    const url = resolveResourceUrl(branding.logo);
    if (!url) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      brandingLogoRef.current = img;
    };
    img.src = url;
  }, [branding?.logo]);

  const active = collection.cards.find((card) => card.id === activeId);

  useEffect(() => {
    if (runtime.current?.content) {
      runtime.current.content.scale.setScalar(scale / STUDIO_MARKER_UNITS);
    }
  }, [scale]);

  // Re-orient the live model when the viewer switches between front and top
  // view (the group is rebuilt on each marker, so keep it in sync there too).
  useEffect(() => {
    const content = runtime.current?.content;
    const card = collection.cards.find((item) => item.id === activeId);
    if (!content || !card) return;
    content.rotation.x = groupRotationX(card, viewMode);
  }, [viewMode, activeId, collection]);

  useEffect(() => {
    if (!soundError) return;
    const timer = setTimeout(() => setSoundError(""), 4000);
    return () => clearTimeout(timer);
  }, [soundError]);

  // Theme particle effect (snow, confetti, hearts, lanterns…) drawn on a
  // transparent canvas over the camera feed while photo mode is on. The same
  // canvas is composited into the captured photo.
  useEffect(() => {
    if (mode !== "ar" || !photoMode || !theme?.particle) return;
    const canvas = overlayCanvasRef.current;
    const host = cameraHost.current;
    if (!canvas || !host) return;
    const stop = startParticleOverlay(canvas, host, theme);
    return stop;
  }, [mode, photoMode, theme]);

  useEffect(() => {
    return () => {
      if (capturedPhoto) URL.revokeObjectURL(capturedPhoto);
    };
  }, [capturedPhoto]);

  useEffect(() => {
    return () => {
      if (capturedVideo) URL.revokeObjectURL(capturedVideo);
    };
  }, [capturedVideo]);

  // Start / stop video recording. The composite canvas is drawn every AR frame
  // while recording (see the animation loop), captured via captureStream() and
  // recorded with MediaRecorder into a single webm/mp4 blob.
  function startVideoRecording() {
    if (videoRecording) return;
    const video = runtime.current?.video;
    const vw = video?.videoWidth;
    const vh = video?.videoHeight;
    if (!vw || !vh) {
      setSoundError(
        "Camera isn't ready yet — wait for the marker to be found, then record.",
      );
      return;
    }
    let canvas = recordCanvasRef.current;
    if (!canvas) {
      canvas = document.createElement("canvas");
      recordCanvasRef.current = canvas;
    }
    canvas.width = vw;
    canvas.height = vh;
    const stream = canvas.captureStream(30);
    // Try a few mime types the phone browsers actually support.
    const candidates = [
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
      "video/mp4",
    ];
    const mimeType = candidates.find(
      (t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t),
    );
    if (!mimeType || !window.MediaRecorder) {
      setSoundError("Video recording isn't supported on this browser.");
      return;
    }
    recordChunksRef.current = [];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size) recordChunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const chunks = recordChunksRef.current;
      recordChunksRef.current = [];
      if (!chunks.length) return;
      const blob = new Blob(chunks, {
        type: mimeType.startsWith("video/mp4") ? "video/mp4" : "video/webm",
      });
      setCapturedVideo((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
    };
    recorder.start();
    videoRecorderRef.current = recorder;
    setVideoRecording(true);
    setRecordSeconds(0);
    const startedAt = performance.now();
    recordTimerRef.current = window.setInterval(() => {
      setRecordSeconds(Math.floor((performance.now() - startedAt) / 1000));
    }, 250);
  }

  function stopVideoRecording() {
    const recorder = videoRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    videoRecorderRef.current = null;
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    setVideoRecording(false);
  }

  function playCurrent(object, action) {
    const state = runtime.current;
    const card = collection.cards.find((c) => c.id === state?.loadedId);
    const index =
      card?.scene.objects.findIndex((item) => item.id === object.id) ?? -1;
    const model = state?.content?.children[index];
    if (!model) return;
    const result = playAction(model, action, () =>
      setSoundError(
        "A sound could not play. Check your phone is not on silent.",
      ),
    );
    setLooping((old) => {
      const next = { ...old };
      if (result === "loop") next[object.id] = action.id;
      else delete next[object.id];
      return next;
    });
  }

  function moveCurrent(objectId, input) {
    const state = runtime.current;
    if (!state) return;
    state.joystickObjectId = objectId;
    state.joystickInput = input || { x: 0, y: 0 };
  }

  const playRef = useRef(playCurrent);
  playRef.current = playCurrent;

  useEffect(() => {
    if (mode !== "ar") return;
    let disposed = false;
    let cleaned = false;
    let mindar = null;
    let stream = null;
    let timer = null;
    let timeout = null;
    const abort = new AbortController();
    const state = {
      activeId: null,
      loadedId: null,
      content: null,
      anchor: null,
      joystickObjectId: null,
      joystickInput: { x: 0, y: 0 },
    };
    runtime.current = state;

    let tapPoint = null;
    const tapStart = (event) => {
      tapPoint = { x: event.clientX, y: event.clientY };
    };
    const tapEnd = (event) => {
      const start = tapPoint;
      tapPoint = null;
      if (
        !start ||
        !mindar?.renderer ||
        !state.content ||
        !state.activeId ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10
      ) {
        return;
      }
      const rect = mindar.renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const pointer = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(pointer, mindar.camera);
      let hit = raycaster.intersectObjects(
        state.content.children.filter((model) => model.visible),
        true,
      )[0]?.object;
      while (hit && hit.parent !== state.content) hit = hit.parent;
      const card = collection.cards.find((item) => item.id === state.activeId);
      const object = card?.scene.objects[state.content.children.indexOf(hit)];
      if (object?.actions?.length) playRef.current(object, object.actions[0]);
    };

    const disposeContent = () => {
      if (!state.content) return;
      state.content.parent?.remove(state.content);
      disposeGroup(state.content);
      state.content = null;
      state.loadedId = null;
    };

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      mindar?.renderer?.setAnimationLoop(null);
      try {
        mindar?.controller?.stopProcessVideo();
      } catch {}
      try {
        mindar?.controller?.worker?.terminate();
      } catch {}
      if (mindar?._boundResize) {
        window.removeEventListener("resize", mindar._boundResize);
      }
      mindar?.video?.srcObject?.getTracks().forEach((track) => track.stop());
      stream?.getTracks().forEach((track) => track.stop());
      mindar?.video?.remove();
      disposeContent();
      mindar?.renderer?.dispose();
      mindar?.renderer?.domElement?.remove();
      mindar?.cssRenderer?.domElement?.remove();
      cameraHost.current?.removeEventListener("pointerdown", tapStart);
      cameraHost.current?.removeEventListener("pointerup", tapEnd);
      stopAllSounds();
      // Stop any in-progress video recording when leaving the AR camera.
      try {
        const rec = videoRecorderRef.current;
        if (rec && rec.state !== "inactive") rec.stop();
      } catch {}
      videoRecorderRef.current = null;
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      setVideoRecording(false);
      if (runtime.current === state) runtime.current = null;
    };

    const activate = (card, anchor) => {
      if (disposed) return;
      if (state.loadedId !== card.id || !state.content) {
        const switchedCard = state.loadedId && state.loadedId !== card.id;
        disposeContent();
        stopAllSounds();
        setLooping({});
        if (switchedCard) setOpenCard(null);

        const group = new THREE.Group();
        // The marker can be flat (table/floor) or vertical (wall/pull-up stand
        // for a photobooth). For a wall marker the studio's "up" already lines
        // up with the real-world up, so we keep the group upright and drop it
        // so the content sits on the marker's bottom edge (≈ the floor).
        if (card.scene.markerOrientation === "wall") {
          group.position.y = -0.5;
        }
        group.rotation.x = groupRotationX(card, viewModeRef.current);
        group.scale.setScalar(scaleRef.current / STUDIO_MARKER_UNITS);
        anchor.group.add(group);
        state.content = group;
        state.anchor = anchor;
        state.loadedId = card.id;
        state.joystickObjectId = null;
        state.joystickInput = { x: 0, y: 0 };

        card.scene.objects.forEach((object) => {
          const model = createAsset(object.assetId, object.color, object.model, object.video);
          applyObjectTransform(model, object);
          setIdleClip(model, validIdleClip(object.idleClip));
          group.add(model);
        });

        Promise.all(group.children.map((model) => model.userData.ready)).then(
          () => {
            if (disposed || state.content !== group) return;
            const failed = group.children.find(
              (model) => model.visible && model.userData.loadError,
            );
            if (failed) {
              setSoundError(
                `A model could not load: ${failed.userData.loadError}`,
              );
            }
          },
        );
      } else if (state.content.parent !== anchor.group) {
        anchor.group.add(state.content);
        state.anchor = anchor;
      }
      state.content?.children.forEach((model) => model.userData.video?.play().catch(() => {}));
      state.activeId = card.id;
      setActiveId(card.id);
    };

    const start = async () => {
      try {
        setError("");
        setReady(false);
        setActiveId(null);
        setLoading("Starting AR camera…");
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            "Open this QR link in Chrome or Safari over HTTPS to use your camera.",
          );
        }
        const { MindARThree } =
          await import("../vendor/mindar-image-three.prod.js");
        if (disposed) return;

        const targetUrl = resolveResourceUrl(collection.target);
        const response = await fetch(targetUrl, { signal: abort.signal });
        if (
          !response.ok ||
          (response.headers.get("content-type") || "").includes("text/html")
        ) {
          throw new Error(
            "The .mind tracking file could not be loaded. Make sure the published folder is deployed.",
          );
        }
        if (disposed) return;

        mindar = new MindARThree({
          container: cameraHost.current,
          imageTargetSrc: targetUrl,
          uiLoading: "no",
          uiScanning: "no",
          uiError: "no",
          maxTrack: 1,
          filterMinCF: 0.001,
          filterBeta: 1000,
          warmupTolerance: 3,
          missTolerance: 5,
        });
        mindar.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
        mindar.renderer.outputColorSpace = THREE.SRGBColorSpace;
        mindar.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        mindar.renderer.toneMappingExposure = 1.1;
        mindar.cssRenderer.domElement.style.pointerEvents = "none";

        mindar._startVideo = async () => {
          const video = document.createElement("video");
          video.autoplay = true;
          video.muted = true;
          video.playsInline = true;
          video.setAttribute("playsinline", "");
          video.style.position = "absolute";
          mindar.video = video;
          cameraHost.current?.appendChild(video);
          setLoading("Allow camera access to scan your markers…");
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
          if (disposed) {
            stream.getTracks().forEach((track) => track.stop());
            throw new DOMException("Camera stopped", "AbortError");
          }
          video.srcObject = stream;
          await video.play();
          if (!video.videoWidth) {
            await new Promise((resolve, reject) => {
              video.onloadedmetadata = resolve;
              video.onerror = reject;
            });
          }
          video.width = video.videoWidth;
          video.height = video.videoHeight;
          setLoading("Loading marker trackers…");
        };

        addLights(mindar.scene, false);

        collection.cards.forEach((card) => {
          const anchor = mindar.addAnchor(card.targetIndex);
          anchor.onTargetFound = () => activate(card, anchor);
          anchor.onTargetLost = () => {
            if (disposed || state.activeId !== card.id) return;
            state.content?.children.forEach((model) => {
              if (model.userData.video) { model.userData.video.muted = true; model.userData.video.pause(); }
            });
            state.activeId = null;
            state.joystickObjectId = null;
            state.joystickInput = { x: 0, y: 0 };
            setActiveId(null);
            stopAllSounds();
            setLooping({});
          };
        });

        cameraHost.current?.addEventListener("pointerdown", tapStart);
        cameraHost.current?.addEventListener("pointerup", tapEnd);

        await Promise.race([
          mindar.start(),
          new Promise((_, reject) => {
            timer = setTimeout(
              () =>
                reject(
                  new Error(
                    "Camera setup took too long. Tap Open AR camera to try again.",
                  ),
                ),
              35000,
            );
          }),
        ]);
        clearTimeout(timer);
        if (disposed) {
          cleanup();
          return;
        }
        // Expose the live video element so the photo/video capture can read it.
        state.video = mindar.video;
        setReady(true);
        setLoading("");

        const started = performance.now();
        let last = started;
        let lastCaptureReq = 0;
        mindar.renderer.setAnimationLoop(() => {
          if (disposed) return;
          const now = performance.now();
          const delta = (now - last) / 1000;
          const t = (now - started) / 1000;
          last = now;

          const card = collection.cards.find(
            (item) => item.id === state.activeId,
          );
          const group = state.content;
          if (card && group) {
            card.scene.objects.forEach((object, i) => {
              const model = group.children[i];
              if (!model) return;
              const motion = updateJoystickMovement(
                model,
                object,
                state.joystickObjectId === object.id
                  ? state.joystickInput
                  : null,
                mindar.camera,
                delta,
              );
              if (model.visible) tickModel(model, delta);
              const fx = actionOffsets(model, now / 1000);
              const pose = sampleKeyframes(object.keyframes, t) || object;
              model.position.x = motion ? motion.x : pose.position[0];
              model.position.z = motion ? motion.z : pose.position[2];
              model.position.y =
                pose.position[1] +
                (object.animation === "float"
                  ? Math.sin(t * 1.6 + i) * 0.12
                  : 0) +
                fx.y * pose.scale;
              model.rotation.x = (pose.rotation[0] * Math.PI) / 180;
              model.rotation.y =
                (pose.rotation[1] * Math.PI) / 180 +
                (motion?.heading || 0) +
                (object.animation === "spin" ? t * 0.28 : 0) +
                fx.rot;
              model.rotation.z =
                (pose.rotation[2] * Math.PI) / 180 + fx.tilt;
              model.scale.setScalar(pose.scale * fx.scale);
            });

            if (card.scene.cards?.length && state.anchor?.group.visible) {
              const host = cameraHost.current;
              positionCards(
                arCards,
                mindar.camera,
                host?.clientWidth || 0,
                host?.clientHeight || 0,
                {
                  card(box, target) {
                    group.localToWorld(target.fromArray(box.position));
                    return true;
                  },
                  anchor(box, target) {
                    const index = card.scene.objects.findIndex(
                      (o) => o.id === box.target.objectId,
                    );
                    const model = group.children[index];
                    if (!model?.visible) return false;
                    model.localToWorld(target.fromArray(box.target.point));
                    return true;
                  },
                },
                { top: 92, bottom: 96 },
              );
            }
          }
          mindar.renderer.render(mindar.scene, mindar.camera);

          // Photobooth capture: composites the live camera video, the 3D
          // models, the theme particles, frame + banner + branding into one
          // JPEG. Done synchronously right after render so the WebGL drawing
          // buffer is still valid.
          if (lastCaptureReq !== captureRequestRef.current) {
            lastCaptureReq = captureRequestRef.current;
            try {
              const video = mindar.video;
              const gl = mindar.renderer.domElement;
              const vw = video?.videoWidth;
              const vh = video?.videoHeight;
              if (vw && vh && gl) {
                const out = document.createElement("canvas");
                out.width = vw;
                out.height = vh;
                const ctx = out.getContext("2d");
                ctx.drawImage(video, 0, 0, vw, vh);
                ctx.drawImage(gl, 0, 0, vw, vh);
                if (photoModeRef.current) {
                  if (overlayCanvasRef.current && theme?.particle) {
                    ctx.drawImage(overlayCanvasRef.current, 0, 0, vw, vh);
                  }
                  drawThemeFrame(ctx, vw, vh, theme);
                  drawBanner(ctx, vw, vh, theme, "");
                }
                const finish = () => {
                  if (disposed) return;
                  out.toBlob((blob) => {
                    if (disposed || !blob) return;
                    setCapturedPhoto(URL.createObjectURL(blob));
                  }, "image/jpeg", 0.92);
                };
                if (
                  photoModeRef.current &&
                  branding &&
                  (branding.companyName ||
                    branding.eventTitle ||
                    branding.eventDate ||
                    branding.poweredBy !== false)
                ) {
                  drawBranding(ctx, vw, vh, branding, brandingLogoRef.current)
                    .then(finish)
                    .catch(finish);
                } else {
                  finish();
                }
              }
            } catch {
              /* capture failed this frame; the user can tap again */
            }
            setCaptureFlash(true);
            window.setTimeout(() => setCaptureFlash(false), 240);
          }

          // Video recording: composite every frame (camera video + 3D + theme
          // particles + frame + branding) onto the record canvas whose stream
          // the MediaRecorder is capturing. Synchronous after render so the
          // WebGL drawing buffer is still valid, same as the photo capture.
          if (videoRecorderRef.current?.state === "recording") {
            const canvas = recordCanvasRef.current;
            const videoEl = mindar.video;
            const glEl = mindar.renderer.domElement;
            if (canvas && videoEl?.videoWidth && videoEl?.videoHeight && glEl) {
              try {
                const rctx = canvas.getContext("2d");
                rctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
                rctx.drawImage(glEl, 0, 0, canvas.width, canvas.height);
                if (photoModeRef.current) {
                  if (overlayCanvasRef.current && theme?.particle) {
                    rctx.drawImage(
                      overlayCanvasRef.current,
                      0,
                      0,
                      canvas.width,
                      canvas.height,
                    );
                  }
                  drawThemeFrame(rctx, canvas.width, canvas.height, theme);
                  drawBanner(rctx, canvas.width, canvas.height, theme, "");
                  if (
                    branding &&
                    (branding.companyName ||
                      branding.eventTitle ||
                      branding.eventDate ||
                      branding.poweredBy !== false)
                  ) {
                    drawBranding(
                      rctx,
                      canvas.width,
                      canvas.height,
                      branding,
                      brandingLogoRef.current,
                    ).catch(() => {});
                  }
                }
              } catch {
                /* skip a frame */
              }
            }
          }
        });
      } catch (e) {
        if (disposed) return;
        const messages = {
          NotAllowedError:
            "Tap 'Open AR camera' below and allow camera permission in your browser.",
          NotFoundError:
            "No camera was found on this device. You can still preview all models in 3D below.",
          NotReadableError:
            "Your camera is currently in use by another app. Close other camera apps and try again.",
          SecurityError:
            "Camera access requires HTTPS in Chrome or Safari.",
        };
        setError(
          messages[e?.name] ||
            e?.message ||
            "Tap Open AR camera below to open the camera.",
        );
        setMode("intro");
        cleanup();
      }
    };

    timeout = setTimeout(() => abort.abort(), 40000);
    start();

    const pause = () => {
      if (document.hidden) setMode("intro");
    };
    const leave = () => cleanup();
    document.addEventListener("visibilitychange", pause);
    window.addEventListener("pagehide", leave);

    return () => {
      disposed = true;
      clearTimeout(timer);
      clearTimeout(timeout);
      abort.abort();
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("pagehide", leave);
      cleanup();
    };
  }, [mode, collection]);

  if (mode === "ar") {
    return (
      <main className={`ar-experience ${isPhotobooth ? "is-photobooth" : ""}`}>
        <div ref={cameraHost} className="ar-camera" />
        {photoMode && theme?.particle && (
          <canvas ref={overlayCanvasRef} className="ar-snow" aria-hidden="true" />
        )}
        {photoMode && ready && active && (
          <div className="photobooth-frame" aria-hidden="true">
            <i className="corner tl" />
            <i className="corner tr" />
            <i className="corner bl" />
            <i className="corner br" />
          </div>
        )}
        {photoMode && ready && active && theme?.banner?.text && (
          <div className="photobooth-banner">
            <span>{theme.emoji}</span>
            <span>{theme.banner.text}</span>
            <span>{theme.emoji}</span>
          </div>
        )}
        {captureFlash && <div className="capture-flash" aria-hidden="true" />}
        {active?.scene.cards?.length > 0 && (
          <div className="ar-card-host">
            <CardOverlay
              key={active.id}
              cards={active.scene.cards}
              registry={arCards}
              compact
              hidden={!active}
              onOpen={setOpenCard}
            />
          </div>
        )}
        {openCard && (
          <LessonCardSheet card={openCard} onClose={() => setOpenCard(null)} />
        )}
        <div className="ar-top">
          <IconButton
            className="ar-control"
            label={
              collection.isDraft
                ? "Back to Create workspace"
                : "Stop camera and view models"
            }
            onClick={() => {
              if (collection.isDraft) {
                window.location.hash = "";
              } else {
                setMode("intro");
              }
            }}
          >
            <ArrowLeft size={21} />
          </IconButton>
          <div>
            <strong>{collection.title}</strong>
            <span>
              <span className={active ? "green-dot" : "pulse-dot"} />
              {!ready
                ? "Starting camera…"
                : active
                  ? `Marker found · ${active.title}`
                  : `Scan any marker (${collection.cards.length} ready)`}
            </span>
          </div>
          {active?.scene.music && (
            <SceneMusic
              key={active.id}
              music={active.scene.music}
              active={!!active}
            />
          )}
          <button
            type="button"
            className="ar-view-toggle"
            aria-pressed={viewMode === "top"}
            title="Rotate the 3D model between front view and top view"
            onClick={() =>
              setViewMode((current) => (current === "top" ? "front" : "top"))
            }
          >
            <Rotate3d size={15} />
            <span>{viewMode === "top" ? "Top view" : "Front view"}</span>
          </button>
          <IconButton
            className="ar-control"
            label="AR viewing tips"
            onClick={() => setTips(!tips)}
          >
            <HelpCircle size={21} />
          </IconButton>
        </div>
        {loading && (
          <div className="ar-loading">
            <LoaderCircle size={34} className="spin" />
            <strong>{loading}</strong>
            <span>Your camera feed stays private on this device.</span>
          </div>
        )}
        {ready && !active && (
          <div className="scan-guide">
            <div className="scan-corners">
              <i />
              <i />
              <i />
              <i />
            </div>
            <p>
              Point your camera at
              <br />
              <strong>
                {collection.cards.length > 1
                  ? `any of the ${collection.cards.length} markers`
                  : collection.cards[0].title}
              </strong>
            </p>
            {collection.cards.length === 1 && (
              <img
                src={resolveResourceUrl(collection.cards[0].marker)}
                alt="Look for this tracking image"
              />
            )}
          </div>
        )}
        {tips && (
          <div className="ar-tips">
            <strong>AR scanning tips</strong>
            <p>
              Hold your phone steady over any printed marker image in good
              lighting. Point at the marker illustration (not the QR code) to
              see its 3D model. Tap a coloured lesson icon to read, listen,
              watch or open its link. If the scene has background music, use
              the music button to play or pause it. When the card lies flat on
              a table the model can look like it is floating — tap the view
              button to switch it between front view and top view.
            </p>
            <button onClick={() => setTips(false)}>
              Got it <Check size={15} />
            </button>
          </div>
        )}
        {soundError && (
          <div className="action-sound-error" role="alert">
            {soundError}
          </div>
        )}
        {ready && active && (
          <>
            <VideoSoundControls
              key={active.id}
              className="ar-video-sound-controls"
              objects={active.scene.objects}
              getVideo={(id) => {
                const index = active.scene.objects.findIndex(object => object.id === id);
                return runtime.current?.content?.children[index]?.userData.video;
              }}
              onError={setSoundError}
            />
            <ActionBar
              className="ar-action-bar"
              objects={active.scene.objects}
              looping={looping}
              onPlay={playCurrent}
            />
            <JoystickDock
              className="ar-joystick"
              objects={active.scene.objects}
              onChange={moveCurrent}
            />
          </>
        )}
        {isPhotobooth && ready && (
          <div className="photobooth-dock">
            <button
              type="button"
              className={`photo-toggle ${photoMode ? "active" : ""}`}
              onClick={() => setPhotoMode((v) => !v)}
              aria-pressed={photoMode}
              aria-label="Toggle photo frame and effects"
            >
              <Sparkles size={16} />
              <span>{photoMode ? "Frame on" : "Frame off"}</span>
            </button>
            <div className="shutter-row">
              <button
                type="button"
                className="shutter photo-shutter"
                disabled={!active || videoRecording}
                aria-label="Take a photo"
                onClick={() => {
                  captureRequestRef.current += 1;
                }}
              >
                <Aperture size={24} />
              </button>
              <button
                type="button"
                className={`shutter video-shutter ${
                  videoRecording ? "recording" : ""
                }`}
                disabled={!active}
                aria-label={
                  videoRecording ? "Stop video recording" : "Record a video"
                }
                onClick={() =>
                  videoRecording ? stopVideoRecording() : startVideoRecording()
                }
              >
                {videoRecording ? <CircleStop size={22} /> : <Video size={22} />}
              </button>
            </div>
            <div className="photo-hint">
              {videoRecording ? (
                <span className="rec-counter">
                  ● REC {String(recordSeconds).padStart(2, "0")}s
                </span>
              ) : active ? (
                <>
                  <Camera size={13} /> Photo · <Video size={13} /> Video
                </>
              ) : (
                "Find the marker"
              )}
            </div>
          </div>
        )}
        {capturedPhoto && (
          <div className="capture-preview" role="dialog" aria-label="Your photo">
            <img src={capturedPhoto} alt="Your event photobooth photo" />
            <div className="capture-preview-actions">
              <a
                className="button primary"
                href={capturedPhoto}
                download={`ar-photobooth-${Date.now()}.jpg`}
              >
                <Download size={16} /> Save photo
              </a>
              <button
                type="button"
                className="button secondary"
                onClick={() => setCapturedPhoto(null)}
              >
                Retake
              </button>
            </div>
          </div>
        )}
        {capturedVideo && (
          <div className="capture-preview" role="dialog" aria-label="Your video">
            <video src={capturedVideo} controls autoPlay playsInline />
            <div className="capture-preview-actions">
              <a
                className="button primary"
                href={capturedVideo}
                download={`ar-photobooth-${Date.now()}.${
                  capturedVideo.startsWith("data:video/mp4") ||
                  capturedVideo.includes(".mp4")
                    ? "mp4"
                    : "webm"
                }`}
              >
                <Download size={16} /> Save video
              </a>
              <button
                type="button"
                className="button secondary"
                onClick={() => setCapturedVideo(null)}
              >
                Record again
              </button>
            </div>
          </div>
        )}
        <div className="ar-bottom">
          <span className="ar-privacy">
            <ShieldCheck size={14} /> Camera stays on your device
          </span>
          <div
            className="ar-scale ar-scale-slider"
            aria-label="Object size"
            role="group"
          >
            <IconButton
              label="Make objects smaller"
              disabled={scale <= 0.5}
              onClick={() => setScale((v) => Math.max(0.5, +(v - 0.1).toFixed(2)))}
            >
              <Minus size={17} />
            </IconButton>
            <input
              type="range"
              min="0.5"
              max="8"
              step="0.1"
              value={scale}
              aria-label="Object size"
              onChange={(e) => setScale(Number(e.target.value))}
            />
            <IconButton
              label="Make objects bigger"
              disabled={scale >= 8}
              onClick={() => setScale((v) => Math.min(8, +(v + 0.1).toFixed(2)))}
            >
              <Plus size={17} />
            </IconButton>
            <span>{Math.round(scale * 100)}%</span>
            {isPhotobooth && (
              <button
                type="button"
                className="ar-life-size"
                onClick={() => setScale(PHOTOBOOTH_DEFAULT_SCALE)}
                title="Reset to a life-size prop (~6 ft with an A4 marker)"
              >
                Life-size
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="viewer-page collection-viewer">
      <header className="viewer-header">
        <a href={APP_BASE} aria-label="WonderLab Studio">
          <Logo small />
        </a>
        {collection.isDraft ? (
          <button
            className="button secondary"
            onClick={() => {
              window.location.hash = "";
            }}
          >
            <ArrowLeft size={15} /> Back to Create
          </button>
        ) : (
          <span className="viewer-top-badge">
            <Sparkles size={13} /> One QR · {collection.cards.length} AR{" "}
            {collection.cards.length === 1 ? "model" : "models"}
          </span>
        )}
      </header>
      <div className="viewer-main viewer-guide">
        <div className="viewer-guide-card">
          <span className="eyebrow">
            <Sparkles size={14} /> HOW TO USE THIS AR
          </span>
          <h1>{collection.title}</h1>
          <p className="viewer-description">
            Tap the button, allow the camera, then point it at your printed
            card.
          </p>
          {error && (
            <div className="camera-error" role="alert">
              <Camera size={20} />
              <p>{error}</p>
            </div>
          )}
          <button
            className="button primary viewer-start"
            onClick={() => setMode("ar")}
          >
            <Camera size={20} /> Open AR camera <ChevronRight size={19} />
          </button>
          <div className="viewer-steps-card">
            <strong>
              <Sparkles size={14} /> 3 quick steps
            </strong>
            <ol className="viewer-steps">
              <li>
                <span>1</span>
                <div>
                  <strong>Tap “Open AR camera”</strong>
                  <small>Your camera feed stays on your device.</small>
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  <strong>Allow camera permission</strong>
                  <small>Choose “Allow” when your browser asks.</small>
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  <strong>Point your camera at the card</strong>
                  <small>
                    The 3D model and its lesson boxes appear on the card.
                  </small>
                </div>
              </li>
            </ol>
          </div>
          {isPhotobooth && (
            <div className="photobooth-setup-card">
              <strong>
                <Sparkles size={15} /> How your AR event photobooth works
              </strong>
              <ol>
                <li>
                  Print the marker and place it on a <strong>wall</strong> or a
                  pull-up stand <strong>behind</strong> where people will stand.
                  Keep its bottom edge near the floor so the 3D content stands
                  on the ground.
                </li>
                <li>
                  Mark a “stand here” spot on the floor in front of the marker.
                </li>
                <li>
                  Scan the QR, open the AR camera, and point it at the person
                  standing at the spot (so the marker behind them stays
                  visible).
                </li>
                <li>
                  The 3D models &amp; theme effects appear around them. Tap{" "}
                  <Aperture size={12} /> to snap a photo, then <strong>Save</strong>.
                </li>
              </ol>
              <p>
                Too big or small in the camera? The real height depends on your
                <strong> printed marker size</strong> — a bigger printed marker
                makes everything bigger. Use the <strong>Size</strong> slider at
                the bottom (or tap <strong>Life-size</strong>) to match: roughly
                500% gives a ~6 ft prop with an A4 marker, less for a larger
                print.
              </p>
            </div>
          )}
          <div className="viewer-note">
            <ShieldCheck size={16} />
            <p>
              Point your camera at the marker illustration (not the QR code).
              <br />
              Works directly in Chrome on Android and Safari on iPhone.
            </p>
          </div>
        </div>
      </div>
      {openCard && (
        <LessonCardSheet card={openCard} onClose={() => setOpenCard(null)} />
      )}
    </main>
  );
}
