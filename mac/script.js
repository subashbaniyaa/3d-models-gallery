import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { parseGIF, decompressFrames } from "https://esm.sh/gifuct-js@2.1.2";

// =======================================================
// Globals

const canvasEl = document.querySelector("#laptop");
const videoEl  = document.createElement("video");

let mainTl, laptopAppearTl, laptopOpeningTl, screenOnTl, cameraOnTl, floatingTl;
let scene, camera, renderer, orbit;
let darkPlasticMaterial, cameraMaterial, baseMetalMaterial, logoMaterial, screenMaterial, keyboardMaterial;
let macGroup, lidGroup, bottomGroup, screenMesh, lightHolder, screenLight;
let screenImageTexture, screenCameraTexture;

let cameraOn = false;
const screenSize = [29.4, 20];

const GIF_PATH = "../assets/ichigo.gif";


// =======================================================
// GIF → CanvasTexture

async function createGifTexture(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`GIF fetch failed: ${res.status}`);
    const buffer = await res.arrayBuffer();

    const gif    = parseGIF(buffer);
    const frames = decompressFrames(gif, true);

    const width  = gif.lsd.width;
    const height = gif.lsd.height;

    const canvas = document.createElement("canvas");
    canvas.width  = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);

    const scratch = document.createElement("canvas");
    scratch.width  = width;
    scratch.height = height;
    const scratchCtx = scratch.getContext("2d");

    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;

    let frameIndex    = 0;
    let prevFrame     = null;
    let prevDisposal  = 0;
    let savedSnapshot = null;

    function drawNextFrame() {
        const frame = frames[frameIndex];

        if (prevFrame) {
            if (prevDisposal === 2) {
                ctx.clearRect(
                    prevFrame.dims.left, prevFrame.dims.top,
                    prevFrame.dims.width, prevFrame.dims.height
                );
            } else if (prevDisposal === 3 && savedSnapshot) {
                ctx.putImageData(savedSnapshot, 0, 0);
            }
        }

        if (frame.disposalType === 3) {
            savedSnapshot = ctx.getImageData(0, 0, width, height);
        }

        const patch = new ImageData(
            new Uint8ClampedArray(frame.patch),
            frame.dims.width,
            frame.dims.height
        );
        scratchCtx.clearRect(0, 0, frame.dims.width, frame.dims.height);
        scratchCtx.putImageData(patch, 0, 0);

        ctx.drawImage(
            scratch,
            0, 0, frame.dims.width, frame.dims.height,
            frame.dims.left, frame.dims.top,
            frame.dims.width, frame.dims.height
        );

        texture.needsUpdate = true;

        prevDisposal = frame.disposalType;
        prevFrame    = frame;
        frameIndex   = (frameIndex + 1) % frames.length;

        setTimeout(drawNextFrame, frame.delay || 80);
    }

    drawNextFrame();
    return texture;
}


// =======================================================
// Bootstrap

async function init() {
    initScene();
    await createMaterials();

    const modelLoader = new GLTFLoader();
    modelLoader.load(
        "../assets/mac-noUv.glb",
        glb => {
            parseModel(glb);
            addScreen();
            addKeyboard();
            createTimelines();
            mainTl.play(0);
            render();
            updateSceneSize();
            window.addEventListener("resize", updateSceneSize);
            const loader = document.getElementById("loader");
            if (loader) { loader.classList.add("hidden"); setTimeout(() => loader.remove(), 450); }
            // Reveal HUD controls
            document.getElementById('controls').style.visibility = 'visible';
            wireControls();
        },
        undefined,
        err => console.error("[model] failed:", err)
    );
}

init();


// =======================================================
// Three.js scene

function initScene() {
    scene  = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 10, 1000);
    camera.position.z = 75;

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, canvas: canvasEl });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);

    scene.add(new THREE.AmbientLight(0xffffff, .2));

    lightHolder = new THREE.Group();
    scene.add(lightHolder);
    const light = new THREE.PointLight(0xFFF5E1, .8);
    light.position.set(0, 5, 50);
    lightHolder.add(light);

    orbit = new OrbitControls(camera, renderer.domElement);
    orbit.minDistance   = 45;
    orbit.maxDistance   = 120;
    orbit.enablePan     = false;
    orbit.enableDamping = true;

    macGroup = new THREE.Group();
    macGroup.position.z = -10;
    scene.add(macGroup);
    lidGroup    = new THREE.Group();
    bottomGroup = new THREE.Group();
    macGroup.add(lidGroup);
    macGroup.add(bottomGroup);
}

function updateSceneSize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

async function createMaterials() {
    const textLoader = new THREE.TextureLoader();

    screenImageTexture = await createGifTexture(GIF_PATH);

    screenCameraTexture = new THREE.VideoTexture(videoEl);
    screenCameraTexture.flipY = false;

    screenMaterial = new THREE.MeshBasicMaterial({
        map: screenImageTexture,
        transparent: true,
        opacity: 0,
        side: THREE.BackSide
    });

    const keyboardTexture = textLoader.load("../assets/keyboard-overlay.png");
    keyboardMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        alphaMap: keyboardTexture,
        transparent: true,
    });

    darkPlasticMaterial  = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .9, metalness: .9 });
    cameraMaterial       = new THREE.MeshBasicMaterial({ color: 0x333333 });
    baseMetalMaterial    = new THREE.MeshStandardMaterial({ color: 0xCECFD3 });
    logoMaterial         = new THREE.MeshBasicMaterial({ color: 0xffffff });
}

function render() {
    orbit.update();
    lightHolder.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);
    requestAnimationFrame(render);
}


// =======================================================
// Model parsing

function parseModel(glb) {
    [...glb.scene.children].forEach(child => {
        if (child.name === "_top") {
            lidGroup.add(child);
            child.children.forEach(mesh => {
                if      (mesh.name === "lid")           mesh.material = baseMetalMaterial;
                else if (mesh.name === "logo")          mesh.material = logoMaterial;
                else if (mesh.name === "screen-frame")  mesh.material = darkPlasticMaterial;
                else if (mesh.name === "camera")        mesh.material = cameraMaterial;
            });
        } else if (child.name === "_bottom") {
            bottomGroup.add(child);
            child.children.forEach(mesh => {
                if      (mesh.name === "base")   mesh.material = baseMetalMaterial;
                else if (["legs","keyboard","inner"].includes(mesh.name)) mesh.material = darkPlasticMaterial;
            });
        }
    });
}

function addScreen() {
    screenMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(screenSize[0], screenSize[1]),
        screenMaterial
    );
    screenMesh.position.set(0, 10.5, -.11);
    screenMesh.rotation.set(Math.PI, 0, 0);
    lidGroup.add(screenMesh);

    screenLight = new THREE.RectAreaLight(0xffffff, 0, screenSize[0], screenSize[1]);
    screenLight.position.set(0, 10.5, 0);
    screenLight.rotation.set(Math.PI, 0, 0);
    lidGroup.add(screenLight);

    const darkScreen = screenMesh.clone();
    darkScreen.position.set(0, 10.5, -.111);
    darkScreen.rotation.set(Math.PI, Math.PI, 0);
    darkScreen.material = darkPlasticMaterial;
    lidGroup.add(darkScreen);
}

function addKeyboard() {
    const keys = new THREE.Mesh(
        new THREE.PlaneGeometry(27.7, 11.6),
        keyboardMaterial
    );
    keys.rotation.set(-.5 * Math.PI, 0, 0);
    keys.position.set(0, .045, 7.21);
    bottomGroup.add(keys);
}


// =======================================================
// Timelines

function createTimelines() {
    floatingTl = gsap.timeline({ repeat: -1 })
        .to([lidGroup.position, bottomGroup.position], { duration: 1.5, y: "+=1", ease: "power1.inOut" }, 0)
        .to([lidGroup.position, bottomGroup.position], { duration: 1.5, y: "-=1", ease: "power1.inOut" })
        .timeScale(0);

    screenOnTl = gsap.timeline({ paused: true })
        .to(screenMaterial, { duration: .1, opacity: .96 }, 0)
        .to(screenLight,    { duration: .1, intensity: 1.5 }, 0);

    laptopOpeningTl = gsap.timeline({ paused: true })
        .from(lidGroup.position, { duration: .75, z: "+=.5" }, 0)
        .fromTo(lidGroup.rotation, { duration: 1, x: .5 * Math.PI }, { x: -.2 * Math.PI }, 0)
        .to(screenOnTl, { duration: .06, progress: 1 }, .05);

    cameraOnTl = gsap.timeline({ paused: true, reversed: true })
        .to(cameraMaterial.color, { duration: .01, r: 0, g: 255, b: 0 }, 0);

    laptopAppearTl = gsap.timeline({ paused: true })
        .fromTo(macGroup.rotation, { x: .5 * Math.PI, y: .2 * Math.PI }, { duration: 2, x: .05 * Math.PI, y: -.1 * Math.PI }, 0)
        .fromTo(macGroup.position, { y: -50 }, { duration: 1, y: -8 }, 0);

    mainTl = gsap.timeline({ defaults: { ease: "none" } })
        .to(laptopAppearTl,  { duration: 1.5, progress: 1 }, 0)
        .to(laptopOpeningTl, { duration: 1,   progress: .34 }, .5)
        .to(floatingTl,      { duration: 1,   timeScale: 1 }, 1);
}


// =======================================================
// Webcam

function connectToWebcam() {
    if (navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: "user" } })
            .then(stream => { videoEl.srcObject = stream; videoEl.play(); })
            .catch(err => console.error("Webcam error:", err));
    }
}


// =======================================================
// HUD controls (replaces lil-gui)

function wireControls() {
    // Webcam toggle button
    const btnCam = document.getElementById('btn-cam');
    btnCam.addEventListener('click', () => {
        cameraOn = !cameraOn;
        btnCam.classList.toggle('active', cameraOn);
        if (cameraOn) {
            if (!videoEl.srcObject) connectToWebcam();
            gsap.to(screenOnTl, { duration: .2, progress: 1 });
            cameraOnTl.play();
        } else {
            cameraOnTl.reverse();
        }
        screenMaterial.map = cameraOn ? screenCameraTexture : screenImageTexture;
    });

    // Opening slider
    const slider = document.getElementById('opening-slider');
    slider.addEventListener('input', () => {
        laptopOpeningTl.progress(slider.value / 100);
    });

    // Reset camera
    document.getElementById('btn-reset').addEventListener('click', () => {
        orbit.reset();
    });

    // Fullscreen
    document.getElementById('btn-fs').addEventListener('click', () => {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
        else document.exitFullscreen?.();
    });
}
