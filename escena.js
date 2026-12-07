import * as THREE from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { Sky } from "three/addons/objects/Sky.js";
// Escena y cámara
const canvas = document.querySelector("#escena");
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
camara.position.set(0, 6, 30);
camara.lookAt(0, 3, -20);


// Niebla del color del horizonte: lo lejano se funde con el cielo
escena.fog = new THREE.Fog(0xf0b98d, 10, 70);

// Renderer
const renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);

// Cielo físico: simula cómo la atmósfera dispersa la luz del sol
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.6;

const cielo = new Sky();
cielo.scale.setScalar(10000);
escena.add(cielo);

const ajustesCielo = cielo.material.uniforms;
ajustesCielo.turbidity.value = 10;
ajustesCielo.rayleigh.value = 3;
ajustesCielo.mieCoefficient.value = 0.005;
ajustesCielo.mieDirectionalG.value = 0.7;

const posicionSol = new THREE.Vector3();

// Ruido fractal: varias capas de ruido, cada una más pequeña
const ruido = new ImprovedNoise();

function altura(x, z) {
    let h = 0;
    let amplitud = 1;
    let frecuencia = 0.03;
    for (let capa = 0; capa < 5; capa++) {
        h += ruido.noise(x * frecuencia, z * frecuencia, 0) * amplitud;
        amplitud *= 0.5;
        frecuencia *= 2;
    }
    const valle = x * x * 0.012;
    const lejosDelCentro = Math.min(Math.abs(x) / 8, 1);
    return valle + h * (1 + 9 * lejosDelCentro);
}

// Terreno: un plano con muchos triángulos
const geometria = new THREE.PlaneGeometry(60, 240, 80, 288); const puntos = geometria.attributes.position;

for (let i = 0; i < puntos.count; i++) {
    const x = puntos.getX(i);
    const y = puntos.getY(i);
    puntos.setZ(i, altura(x, y));
}
geometria.computeVertexNormals();

// Colores: prado, roca y nieve
const normales = geometria.attributes.normal;
const verde = new THREE.Color(0x4f8a3a);
const roca = new THREE.Color(0x6e6470);
const nieve = new THREE.Color(0xf3eef2);
const colores = [];

for (let i = 0; i < puntos.count; i++) {
    const h = puntos.getZ(i);
    const llano = normales.getZ(i);

    const cantidadRoca = Math.max(
        THREE.MathUtils.smoothstep(h, 6, 11),
        THREE.MathUtils.smoothstep(1 - llano, 0.3, 0.5)
    );
    const cantidadNieve = THREE.MathUtils.smoothstep(h, 10, 13);

    const color = verde.clone().lerp(roca, cantidadRoca).lerp(nieve, cantidadNieve);
    colores.push(color.r, color.g, color.b);
}
geometria.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
const material = new THREE.MeshStandardMaterial({ vertexColors: true });
const terreno = new THREE.Mesh(geometria, material);
terreno.rotation.x = -Math.PI / 2;
escena.add(terreno);

// Pinos: un cono repetido muchas veces
const copaGeometria = new THREE.ConeGeometry(0.5, 1.8, 6);
copaGeometria.translate(0, 0.9, 0);
const copaMaterial = new THREE.MeshStandardMaterial({ color: 0x2f4a32, flatShading: true });

const numeroPinos = 1500;
const pinos = new THREE.InstancedMesh(copaGeometria, copaMaterial, numeroPinos);
const ayudante = new THREE.Object3D();

let colocados = 0;
let intentos = 0;

while (colocados < numeroPinos && intentos < 20000) {
    intentos++;
    const x = (Math.random() - 0.5) * 60;
    const z = (Math.random() - 0.5) * 240;
    const y = altura(x, -z);

    // Ni en el centro del valle, ni muy abajo, ni en la zona de roca y nieve
    if (Math.abs(x) < 3 || y < 0.5 || y > 9) {
        continue;
    }

    const tamano = 0.6 + Math.random() * 0.8;
    ayudante.position.set(x, y, z);
    ayudante.scale.set(tamano, tamano, tamano);
    ayudante.updateMatrix();
    pinos.setMatrixAt(colocados, ayudante.matrix);
    colocados++;
}

escena.add(pinos);
// Luces: el sol bajo y cálido, y una luz ambiente malva
const sol = new THREE.DirectionalLight(0xffc9a0, 2.5);
sol.position.set(10, 5, -30);
escena.add(sol);
const ambiente = new THREE.AmbientLight(0x8a7ca8, 0.8);
escena.add(ambiente);
// Vacas: cargamos el modelo y lo copiamos varias veces
const cargador = new FBXLoader();
const mezcladores = [];
const vacas = [];

const reloj = new THREE.Clock();

cargador.load("modelos/Cow.fbx", (modelo) => {
    console.log("Animaciones de la vaca:", modelo.animations.map((a) => a.name));
    // Arreglo: el FBX trae los materiales transparentes
    modelo.traverse((parte) => {
        if (parte.isMesh) {
            const materiales = Array.isArray(parte.material) ? parte.material : [parte.material];
            materiales.forEach((m) => {
                m.opacity = 1;
                m.transparent = false;
            });
        }
    });
    // Que mida 1,2 de alto, venga del tamaño que venga
    const caja = new THREE.Box3().setFromObject(modelo);
    const escala = 1.2 / (caja.max.y - caja.min.y);
    // Animación: la de estar quieta o comer; si no, la primera
    const animacion =
        modelo.animations.find((a) => /walk/i.test(a.name)) || modelo.animations[0];
    const lugares = [[2, 20], [-3.5, 12], [-5, 6], [4, 2], [3.5, -10], [-4, -22]];
    lugares.forEach(([x, z]) => {
        const vaca = SkeletonUtils.clone(modelo);
        vaca.scale.set(escala, escala, escala);
        vaca.position.set(x, altura(x, -z), z);
        vaca.rotation.y = Math.random() * Math.PI * 2;
        escena.add(vaca);
        vacas.push({ modelo: vaca, velocidad: 0.3 + Math.random() * 0.3 });

        if (animacion) {
            const mezclador = new THREE.AnimationMixer(vaca);
            const accion = mezclador.clipAction(animacion);
            accion.time = Math.random() * animacion.duration;
            accion.play();
            mezcladores.push(mezclador);
        }
    });
});
// Estrellas: 4000 puntos repartidos por la cúpula del cielo
const posiciones = [];
for (let i = 0; i < 4000; i++) {
    const giro = Math.random() * Math.PI * 2;
    const inclinacion = Math.acos(Math.random());
    const radio = 150;
    posiciones.push(
        radio * Math.sin(inclinacion) * Math.cos(giro),
        radio * Math.cos(inclinacion),
        radio * Math.sin(inclinacion) * Math.sin(giro)
    );
}
const estrellasGeometria = new THREE.BufferGeometry();
estrellasGeometria.setAttribute("position", new THREE.Float32BufferAttribute(posiciones, 3));
const estrellasMaterial = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.6,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false

});
const estrellas = new THREE.Points(estrellasGeometria, estrellasMaterial);
escena.add(estrellas);
// Vía Láctea: miles de estrellas concentradas en una franja del cielo
const viaPosiciones = [];
const viaColores = [];
const colorEstrella = new THREE.Color();
const ejeInclinacion = new THREE.Vector3(0, 0, 1);
const inclinacionBanda = THREE.MathUtils.degToRad(50);

for (let i = 0; i < 35000; i++) {
    const angulo = Math.random() * Math.PI * 2;
    const desvio = (Math.random() + Math.random() + Math.random() - 1.5) * 0.25;

    const punto = new THREE.Vector3(Math.cos(angulo), desvio, Math.sin(angulo));
    punto.normalize().multiplyScalar(140);
    punto.applyAxisAngle(ejeInclinacion, inclinacionBanda);

    if (punto.y < 0) {
        continue;
    }

    viaPosiciones.push(punto.x, punto.y, punto.z);
    colorEstrella.setHSL(0.55 + Math.random() * 0.2, 0.5, 0.7 + Math.random() * 0.3);
    viaColores.push(colorEstrella.r, colorEstrella.g, colorEstrella.b);
}

const viaGeometria = new THREE.BufferGeometry();
viaGeometria.setAttribute("position", new THREE.Float32BufferAttribute(viaPosiciones, 3));
viaGeometria.setAttribute("color", new THREE.Float32BufferAttribute(viaColores, 3));

const viaMaterial = new THREE.PointsMaterial({
    size: 0.35,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false
});
const viaLactea = new THREE.Points(viaGeometria, viaMaterial);
escena.add(viaLactea);
// Mancha de luz difuminada (para la nebulosa)
function crearManchaLuz() {
    const lienzo = document.createElement("canvas");
    lienzo.width = 128;
    lienzo.height = 128;
    const ctx = lienzo.getContext("2d");
    const degradado = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    degradado.addColorStop(0, "rgba(255, 255, 255, 0.6)");
    degradado.addColorStop(0.4, "rgba(255, 255, 255, 0.15)");
    degradado.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = degradado;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(lienzo);
}

const texturaMancha = crearManchaLuz();
const nebulosa = new THREE.Group();

function anadirMancha(angulo, colores, tamanoMin, tamanoMax) {
    const punto = new THREE.Vector3(Math.cos(angulo), (Math.random() - 0.5) * 0.12, Math.sin(angulo));
    punto.normalize().multiplyScalar(135);
    punto.applyAxisAngle(ejeInclinacion, inclinacionBanda);
    if (punto.y < 0) {
        return;
    }
    const color = colores[Math.floor(Math.random() * colores.length)];
    const mancha = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: texturaMancha,
            color: color,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
            toneMapped: false
        })
    );
    mancha.position.copy(punto);
    const tamano = tamanoMin + Math.random() * (tamanoMax - tamanoMin);
    mancha.scale.set(tamano, tamano, 1);
    nebulosa.add(mancha);
}

// Nubes de gas a lo largo de toda la franja: violetas, azules y rosas
for (let i = 0; i < 80; i++) {
    anadirMancha(Math.random() * Math.PI * 2, [0x8a7cff, 0x5fa8ff, 0xff9fd0], 25, 60);
}

// Núcleo de la galaxia: más brillante y cálido, delante y arriba
for (let i = 0; i < 20; i++) {
    anadirMancha(-Math.PI / 2 + 0.45 + (Math.random() - 0.5) * 0.6, [0xffd6a0, 0xffb8d0], 40, 70);}

escena.add(nebulosa);
// Colores del atardecer y de la noche
const nieblaTarde = new THREE.Color(0xf0b98d);
const nieblaNoche = new THREE.Color(0x0b1026);
const luzTarde = new THREE.Color(0xffc9a0);
const luzLuna = new THREE.Color(0x9fb4ff);


// Vuelo de la cámara según el scroll
const recorrido = 70;
let camaraZ = 30;

// Bucle de animación
function animar() {
    const delta = reloj.getDelta();
    mezcladores.forEach((mezclador) => mezclador.update(delta));
    // Las vacas avanzan hacia donde miran y siguen el terreno
    vacas.forEach((v) => {
        const vaca = v.modelo;
        vaca.rotation.y += (Math.random() - 0.5) * 0.02;
        vaca.position.x += Math.sin(vaca.rotation.y) * v.velocidad * delta;
        vaca.position.z += Math.cos(vaca.rotation.y) * v.velocidad * delta;

        // Si se alejan mucho del centro, se dan la vuelta
        if (vaca.position.x > 6) vaca.rotation.y = -Math.PI / 2;
        if (vaca.position.x < -6) vaca.rotation.y = Math.PI / 2;

        vaca.position.y = altura(vaca.position.x, -vaca.position.z);
    });
    const scrollMaximo = document.documentElement.scrollHeight - window.innerHeight;
    const progreso = scrollMaximo > 0 ? window.scrollY / scrollMaximo : 0;

    const objetivoZ = 30 - progreso * recorrido;
    camaraZ += (objetivoZ - camaraZ) * 0.05;

    camara.position.set(0, 6 + progreso * 8, camaraZ);
    const mirarArriba = THREE.MathUtils.smoothstep(progreso, 0.8, 1) * 25;
    camara.lookAt(0, 3 + mirarArriba, camaraZ - 50);

    // El sol baja con el scroll: de 8 grados sobre el horizonte a 6 por debajo
    const elevacion = 8 - THREE.MathUtils.smoothstep(progreso, 0.1, 0.85) * 14;
    const phi = THREE.MathUtils.degToRad(90 - elevacion);
    const theta = THREE.MathUtils.degToRad(165);
    posicionSol.setFromSphericalCoords(1, phi, theta);
    ajustesCielo.sunPosition.value.copy(posicionSol);
    sol.position.copy(posicionSol).multiplyScalar(100);

    // Anochece según lo que has bajado
    const noche = THREE.MathUtils.smoothstep(progreso, 0.55, 0.95); escena.fog.color.lerpColors(nieblaTarde, nieblaNoche, noche);
    sol.color.lerpColors(luzTarde, luzLuna, noche);
    sol.intensity = 2.5 - noche * 2;
    ambiente.intensity = 0.8 - noche * 0.5;
    estrellasMaterial.opacity = noche;
    estrellas.position.copy(camara.position);

    const brilloVia = THREE.MathUtils.smoothstep(progreso, 0.85, 1);
    viaMaterial.opacity = brilloVia * 0.9;
    viaLactea.position.copy(camara.position);
    nebulosa.position.copy(camara.position);
    nebulosa.children.forEach((mancha) => {
        mancha.material.opacity = brilloVia * 0.25;
    });

    // El cielo gira muy despacio, como en una foto de larga exposición
    viaLactea.rotation.y += delta * 0.03;
    nebulosa.rotation.y += delta * 0.03;

    renderer.render(escena, camara);
    requestAnimationFrame(animar);
}
animar();

// Si cambia el tamaño de la ventana, se ajusta todo
window.addEventListener("resize", () => {
    camara.aspect = window.innerWidth / window.innerHeight;
    camara.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
