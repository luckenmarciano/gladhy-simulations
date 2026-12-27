/**
 * Skenario "Formasi J-Sweep" — adegan 3D pengenalan (tidak menilai kompetensi, hanya mencatat tur selesai).
 * Model dari aset Blender OPRC (tug boat ×2, oil boom bentuk J, tali tarik, tumpahan minyak,
 * skimmer sikat) dibundel sebagai satu .glb di dalam HTML: tidak ada fetch atau aset eksternal,
 * sehingga tetap jalan di iframe sandbox dengan CSP mount /games (img-src blob: dipakai GLTFLoader).
 *
 * Sumber aset: assets/jsweep_web.glb, diekspor oleh assets/export_web_jsweep.py
 * (mesh berat di-decimate, tekstur WebP 1024). Sumbu glTF: X = arah gerak formasi,
 * Y = atas, Z = sisi kanan (lengan pendek J di Z ≈ 36 m).
 *
 * Dinilai dengan mode CLIENT Gladhy (tanpa engine-core dan replay server): setelah peserta
 * membuka kelima bagian tur dan menekan Selesai, build mengirim
 *   {type:'stage_complete', stage_key:'tour', score:100, passed:true, time_sec}
 *   {type:'scenario_complete'}
 * Halaman induk lalu memanggil /submit; tahap 'tour' di gameTemplates.js menentukan kelulusan.
 * Tanpa induk (dibuka langsung) tombol terakhir mengulang tur dari awal.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { makeWaterNormals } from '../oilspill-boom/water-normals.js'
import glbBytes from './assets/jsweep_web.glb'

const SCENARIO_KEY = 'oprc-jsweep-v1'
const $ = (id) => document.getElementById(id)
const SMALL = Math.min(innerWidth, innerHeight) < 760
const rad = (d) => (d * Math.PI) / 180

/* ═════════════ RENDERER & ADEGAN ═════════════ */
function gagalMulai(judul, saran) {
  $('btnStart').textContent = judul
  $('errMsg').textContent = saran
  $('errMsg').classList.remove('hide')
}
let renderer
try {
  renderer = new THREE.WebGLRenderer({ antialias: !SMALL, powerPreference: 'high-performance' })
} catch (err) {
  gagalMulai('3D tidak tersedia', 'Peramban atau perangkat ini tidak bisa menampilkan adegan 3D (WebGL). Aktifkan akselerasi perangkat keras di pengaturan peramban, atau buka pelajaran ini di peramban atau perangkat lain.')
  throw err   // sisa skrip bergantung pada renderer
}
renderer.setPixelRatio(Math.min(devicePixelRatio, SMALL ? 1.5 : 2))
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.5
$('app').prepend(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 1, 6000)
camera.position.set(5, 78, 115)
const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(-2, 0, 20)
controls.enableDamping = true
controls.dampingFactor = 0.07
controls.minDistance = 8
controls.maxDistance = 420
controls.maxPolarAngle = Math.PI * 0.48

const sky = new Sky()
sky.scale.setScalar(5000)
const sun = new THREE.Vector3()
{
  const u = sky.material.uniforms
  u.turbidity.value = 8; u.rayleigh.value = 2.2
  u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8
  sun.setFromSphericalCoords(1, rad(45), rad(200))
  u.sunPosition.value.copy(sun)
}
const pmrem = new THREE.PMREMGenerator(renderer)
const envS = new THREE.Scene(); envS.add(sky)
scene.environment = pmrem.fromScene(envS).texture
scene.add(sky)

// Laut biru: bidang PBR dengan peta normal prosedural yang digeser (lebih biru dan lebih ringan
// daripada Water.js yang memantulkan langit putih penuh).
const waterNormals = makeWaterNormals(256)
waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping
waterNormals.repeat.set(120, 120)
const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshPhysicalMaterial({
  color: 0x0a4d73, roughness: 0.16, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2,
  normalMap: waterNormals, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.55,
}))
water.rotation.x = -Math.PI / 2
scene.add(water)

scene.add(new THREE.HemisphereLight(0xbcd8ef, 0x0e2433, 0.55))
const key = new THREE.DirectionalLight(0xfff1de, 2.4)
key.position.copy(sun).multiplyScalar(300)
scene.add(key)

/* ═════════════ MODEL ═════════════ */
const N = {}            // node per nama: Tug, Tug2, OilBoom_J, TowLine, TowLine2, Slick_JSweep, Skimmer_JSweep
const base = {}         // posisi & rotasi awal untuk animasi apung
const formation = new THREE.Group()
scene.add(formation)

function onModel(gltf) {
  formation.add(gltf.scene)
  gltf.scene.traverse((o) => {
    if (o.name && o.parent === gltf.scene) {
      N[o.name] = o
      base[o.name] = { p: o.position.clone(), r: o.rotation.clone() }
    }
  })
  const slick = N.Slick_JSweep
  if (slick) {
    // tumpahan tepat di atas permukaan air: hindari z-fighting dengan bidang Water
    slick.position.y += 0.06; base.Slick_JSweep.p.y += 0.06
    slick.traverse((o) => {
      if (!o.isMesh) return
      o.renderOrder = 2
      // pantulan langit diredam supaya inti tetap hitam kecokelatan, bukan cermin abu-abu
      o.material.transparent = true; o.material.depthWrite = false; o.material.envMapIntensity = 0.3
      // 9 cm di atas air tidak cukup saat kamera jauh (ponsel): tanpa ini minyak kalah oleh bidang air dan hilang
      o.material.polygonOffset = true; o.material.polygonOffsetFactor = -1; o.material.polygonOffsetUnits = -200
    })
  }
  $('btnStart').disabled = false
  $('btnStart').textContent = 'Mulai jelajah'
}
// Di Chrome GLTFLoader memuat tekstur lewat ImageBitmapLoader (fetch ke blob:), yang diblokir
// connect-src 'self' pada CSP /games. Paksa TextureLoader (<img src="blob:">, diizinkan img-src blob:).
const loader = new GLTFLoader()
loader.register((parser) => {
  parser.textureLoader = new THREE.TextureLoader(parser.options.manager)
  return { name: 'gladhy_img_texture_loader' }
})
loader.parse(
  glbBytes.buffer.slice(glbBytes.byteOffset, glbBytes.byteOffset + glbBytes.byteLength), '', onModel,
  (err) => { gagalMulai('Model gagal dimuat', 'Muat ulang halaman ini. Bila masih gagal, coba peramban atau perangkat lain.'); console.error(err) },
)

/* ═════════════ TUR ═════════════ */
// p = posisi kamera, c = titik pandang, w = rasio lebar:tinggi bidang bebas yang dibutuhkan bagian itu.
// Di layar yang lebih sempit dari w (ponsel tegak) kamera mundur supaya isinya tetap masuk.
const STEPS = [
  {
    t: 'Formasi J-Sweep dari udara', p: [5, 78, 115], c: [-2, 0, 20], w: 1.4,
    d: 'Dua tug boat bergerak sejajar dan menarik kedua ujung oil boom. Boom melengkung membentuk huruf J dengan mulut terbuka ke arah gerak, sehingga minyak di depan formasi tergiring masuk.',
  },
  {
    t: 'Tug boat penarik', p: [78, 16, -22], c: [45, 3, 6], w: 0.8,
    d: 'Setiap tug menarik satu ujung boom lewat tali tarik dari buritannya. Kecepatan tarik harus pelan, umumnya di bawah sekitar 0,7 knot relatif terhadap air, supaya minyak tidak lolos di bawah skirt boom.',
  },
  {
    t: 'Lengan panjang dan lengan pendek', p: [12, 22, 70], c: [-15, 0, 18], w: 1.5,
    d: 'Lengan panjang (±47 m) menggiring minyak ke dalam. Lengan pendek (±13 m) bersama lengkung J membentuk kantong. Jarak antar-tug mengatur lebar mulut sapuan.',
  },
  {
    t: 'Kantong J dan tumpahan', p: [-12, 30, 48], c: [-36, 0, 18], w: 1.0,
    d: 'Minyak terkumpul dan menebal di kantong J. Lapisan tebal berwarna hitam kecokelatan, sedangkan tepi yang sangat tipis memantulkan warna pelangi (sheen).',
  },
  {
    t: 'Skimmer sikat di dasar kantong', p: [-36, 4.5, 27], c: [-45.5, 0.6, 18], w: 0.6,
    d: 'Skimmer ditempatkan di bagian terdalam kantong, tempat minyak paling tebal. Sabuk sikatnya mengangkat minyak dari permukaan lalu pompa mengirimkannya ke tangki penampung.',
  },
]
let step = 0, camAnim = null, started = false
const camTo = (s) => {
  const t = new THREE.Vector3(...s.c)
  const mundur = Math.max(1, s.w / aturBingkai())
  camAnim = { p: new THREE.Vector3(...s.p).sub(t).multiplyScalar(mundur).add(t), t }
}
// Di ponsel panel penjelasan menutup sebagian besar layar (bawah bila tegak, kiri bila mendatar):
// geser gambar setengah ukuran panel supaya titik pandang jatuh di tengah bidang yang masih terlihat.
// Mengembalikan rasio lebar bidang itu terhadap tinggi layar.
function aturBingkai() {
  const W = innerWidth, H = innerHeight, dock = $('dock').getBoundingClientRect()
  if (dock.width > W * 0.7) { camera.setViewOffset(W, H, 0, (H - dock.top) / 2, W, H); return W / H }
  if (H <= 480) { camera.setViewOffset(W, H, -dock.right / 2, 0, W, H); return (W - dock.right) / H }
  camera.clearViewOffset()
  return W / H
}
controls.addEventListener('start', () => { camAnim = null })

function renderStep() {
  const s = STEPS[step]
  $('stepNo').textContent = `Bagian ${step + 1} dari ${STEPS.length}`
  $('stepTitle').textContent = s.t
  $('stepText').textContent = s.d
  $('dots').innerHTML = STEPS.map((_, i) => `<span class="${i <= step ? 'on' : ''}"></span>`).join('')
  $('btnPrev').disabled = step === 0
  $('btnNext').textContent = step === STEPS.length - 1 ? (embedded ? (sent ? 'Mengirim hasil…' : 'Selesai') : 'Ulangi dari awal') : 'Berikutnya'
  $('btnNext').disabled = sent && step === STEPS.length - 1
  camTo(s)
}
let startedAt = performance.now(), sent = false
$('btnStart').onclick = () => {
  started = true; startedAt = performance.now()
  $('scrBrief').classList.add('hide'); $('dock').classList.remove('hide'); $('hint').classList.remove('hide')
  step = 0; renderStep()
}
$('btnPrev').onclick = () => { if (step > 0) { step--; renderStep() } }
$('btnNext').onclick = () => {
  if (step < STEPS.length - 1) { step++; renderStep(); return }
  if (!embedded) { step = 0; renderStep(); return }
  if (sent) return
  sent = true
  $('btnNext').disabled = true; $('btnNext').textContent = 'Mengirim hasil…'   // terkirim atau tidaknya ditampilkan halaman induk
  const time_sec = Math.round((performance.now() - startedAt) / 1000)
  parent.postMessage({ type: 'stage_complete', stage_key: 'tour', score: 100, passed: true, time_sec }, '*')
  parent.postMessage({ type: 'scenario_complete', protocol: 2, scenario_key: SCENARIO_KEY }, '*')
}

/* ═════════════ LOOP ═════════════ */
const clock = new THREE.Clock()
let tAcc = 0
function bob(name, t, amp, roll, ph) {
  const o = N[name], b = base[name]
  if (!o) return
  o.position.y = b.p.y + Math.sin(t * 0.9 + ph) * amp
  o.rotation.x = b.r.x + Math.sin(t * 0.7 + ph) * roll
  o.rotation.z = b.r.z + Math.sin(t * 0.55 + ph * 1.3) * roll * 0.6
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta()); tAcc += dt
  waterNormals.offset.set(tAcc * 0.012, tAcc * 0.007)
  bob('Tug', tAcc, 0.12, rad(1.1), 0)
  bob('Tug2', tAcc, 0.12, rad(1.1), 1.7)
  bob('Skimmer_JSweep', tAcc, 0.05, rad(1.6), 0.6)
  if (camAnim) {
    camera.position.lerp(camAnim.p, 0.05); controls.target.lerp(camAnim.t, 0.05)
    if (camera.position.distanceTo(camAnim.p) < 0.3) camAnim = null
  } else if (!started) {
    // orbit pelan di layar pembuka
    const a = tAcc * 0.04
    camera.position.set(-2 + Math.sin(a) * 120, 70, 20 + Math.cos(a) * 120)
  }
  controls.update()
  renderer.render(scene, camera)
})

addEventListener('resize', () => {
  const tegakSebelumnya = camera.aspect < 1
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
  if (!started) return
  aturBingkai()
  if (tegakSebelumnya !== camera.aspect < 1) camTo(STEPS[step])   // ponsel diputar: bingkai ulang
})

/* ═════════════ JABAT TANGAN DENGAN GLADHY ═════════════ */
// Mode CLIENT tidak mengirim init, jadi dijalankan di dalam iframe = tertanam di Gladhy.
const embedded = window.parent !== window
if (embedded) {
  parent.postMessage({ type: 'scenario_ready', protocol: 2, scenario_key: SCENARIO_KEY }, '*')
}
