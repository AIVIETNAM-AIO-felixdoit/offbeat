import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { makeRng } from '../sim/rng.ts'

export const NUCLEI = [
  { key: 'th', color: '#1b5fd0', at: [-0.7, 1.25, 0], size: [1.25, 0.72, 0.8] },
  { key: 'stn', color: '#b81b78', at: [-0.1, -1.55, 0.2], size: [0.85, 0.36, 0.55] },
  { key: 'gpe', color: '#6a3fc8', at: [3.05, 0.15, -0.1], size: [0.5, 1.25, 0.8] },
  { key: 'gpi', color: '#08756f', at: [1.75, -0.35, 0], size: [0.42, 0.95, 0.65] },
] as const
export type LabelKey = (typeof NUCLEI)[number]['key'] | 'cortex' | 'lead'

const FLIGHT = 0.4 // seconds a drawn spike takes to travel along its axon

function neuronGeometry(): THREE.BufferGeometry {
  const rng = makeRng(11)
  const parts: THREE.BufferGeometry[] = [new THREE.IcosahedronGeometry(0.085, 2)]
  for (let i = 0; i < 6; i++) {
    const dir = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize()
    const len = 0.17 + rng() * 0.14
    const cone = new THREE.ConeGeometry(0.03, len, 5, 1, true).toNonIndexed()
    cone.translate(0, len / 2 + 0.05, 0)
    cone.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
    parts.push(cone)
  }
  return mergeGeometries(parts)
}

/** The 3D circuit. Cell order matches the simulation: thalamus, STN, GPe, GPi. */
export class Circuit {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60)
  private readonly controls: OrbitControls
  private readonly cells: THREE.InstancedMesh
  private readonly rest: THREE.Color[] = []
  private readonly bright: THREE.Color[] = []
  private readonly heat: Float32Array
  private readonly fired: Float32Array
  private readonly axons: THREE.ShaderMaterial
  private readonly halo: THREE.Sprite
  private readonly contact: THREE.MeshStandardMaterial
  private readonly clock = new THREE.Timer()
  private readonly n: number
  private readonly host: HTMLElement
  private readonly labels: Partial<Record<LabelKey, HTMLElement | null>>
  private readonly anchors: Record<LabelKey, THREE.Vector3>
  private readonly observer: ResizeObserver
  private stim = 0
  private raf = 0

  constructor(host: HTMLElement, labels: Partial<Record<LabelKey, HTMLElement | null>>, n: number) {
    this.host = host
    this.labels = labels
    this.n = n
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    host.prepend(this.renderer.domElement)
    this.camera.position.set(1.2, 0.9, 12.4)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.target.set(0.95, 0.35, 0)
    this.controls.enablePan = false
    this.controls.enableZoom = false
    this.controls.enableDamping = true
    this.controls.autoRotate = !calm
    this.controls.autoRotateSpeed = 0.5
    this.controls.minAzimuthAngle = -0.55
    this.controls.maxAzimuthAngle = 0.55
    this.controls.minPolarAngle = 1.1
    this.controls.maxPolarAngle = 1.8
    // Page scrolling keeps working when a finger starts on the canvas.
    this.renderer.domElement.style.touchAction = 'pan-y'

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#b9b4e0', 2.4))
    const key = new THREE.DirectionalLight('#ffffff', 2)
    key.position.set(-4, 6, 8)
    this.scene.add(key)

    const rng = makeRng(4)
    const total = n * 4
    const spots: THREE.Vector3[] = []
    this.cells = new THREE.InstancedMesh(neuronGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.55 }), total)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    NUCLEI.forEach((nuc, b) => {
      const base = new THREE.Color(nuc.color)
      const pale = base.clone().lerp(new THREE.Color('#dfe3f4'), 0.62)
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        const phi = Math.acos(1 - 2 * u)
        const theta = Math.PI * (1 + Math.sqrt(5)) * i
        const r = 0.55 + 0.45 * Math.cbrt(rng())
        const p = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)).multiplyScalar(r)
        p.multiply(new THREE.Vector3(...nuc.size))
        // The two pallidal segments curve around the inner structures.
        if (b >= 2) p.x -= 0.32 * p.y * p.y
        p.add(new THREE.Vector3(...nuc.at))
        spots.push(p)
        q.setFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6))
        const s = 0.95 + rng() * 0.45
        m.compose(p, q, new THREE.Vector3(s, s, s))
        this.cells.setMatrixAt(b * n + i, m)
        this.cells.setColorAt(b * n + i, pale)
        this.rest.push(pale)
        this.bright.push(base)
      }
    })
    this.scene.add(this.cells)
    this.heat = new Float32Array(total)
    this.fired = new Float32Array(total + 1).fill(-10)

    // Axons follow the model's own wiring (see network.ts).
    const pos: number[] = []
    const along: number[] = []
    const src: number[] = []
    const tint: number[] = []
    const SEG = 14
    const axon = (a: THREE.Vector3, b: THREE.Vector3, bow: THREE.Vector3, source: number, color: THREE.Color) => {
      const mid = a.clone().add(b).multiplyScalar(0.5).add(bow)
      const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(SEG)
      for (let i = 0; i < SEG; i++) for (const j of [i, i + 1]) {
        pos.push(pts[j].x, pts[j].y, pts[j].z)
        along.push(j / SEG)
        src.push(source)
        tint.push(color.r, color.g, color.b)
      }
    }
    const [th, stn, gpe, gpi] = [0, 1, 2, 3].map((b) => b * n)
    const col = NUCLEI.map((x) => new THREE.Color(x.color))
    const bow = (x: number, y: number) => new THREE.Vector3(x + (rng() - 0.5) * 0.4, y + (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.9)
    const cortex = new THREE.Vector3(-1.5, 4.6, 0)
    for (let i = 0; i < n; i++) {
      const w = (k: number) => (i + k + n) % n
      for (const k of [0, 1]) {
        axon(spots[stn + i], spots[gpe + w(k)], bow(0.6, -1.3), stn + i, col[1])
        axon(spots[stn + i], spots[gpi + w(k)], bow(0.2, -0.6), stn + i, col[1])
        axon(spots[gpe + i], spots[stn + w(-k)], bow(0.2, -0.5), gpe + i, col[2])
      }
      axon(spots[gpe + i], spots[gpi + w(-1)], bow(0, 0.4), gpe + i, col[2])
      axon(spots[gpi + i], spots[th + i], bow(0.3, 1), gpi + i, col[3])
      axon(cortex.clone().add(new THREE.Vector3((rng() - 0.5) * 1.6, 0, (rng() - 0.5) * 0.8)), spots[th + i], bow(0, 0), total, new THREE.Color('#1c1440'))
    }
    const lines = new THREE.BufferGeometry()
    lines.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    lines.setAttribute('along', new THREE.Float32BufferAttribute(along, 1))
    lines.setAttribute('src', new THREE.Float32BufferAttribute(src, 1))
    lines.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3))
    this.axons = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { now: { value: 0 }, fired: { value: this.fired } },
      vertexShader: `
        attribute float along; attribute float src; attribute vec3 tint;
        uniform float now; uniform float fired[${total + 1}];
        varying vec4 vColor;
        void main() {
          float head = (now - fired[int(src + 0.5)]) / ${FLIGHT.toFixed(2)};
          float d = (along - head) * 5.0;
          float pulse = exp(-d * d) * step(0.0, head);
          vColor = vec4(tint, 0.09 + 0.75 * pulse);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `varying vec4 vColor; void main() { gl_FragColor = linearToOutputTexel(vColor); }`,
    })
    const mesh = new THREE.LineSegments(lines, this.axons)
    mesh.frustumCulled = false
    this.scene.add(mesh)

    // Stimulating lead with four contacts; the second from the tip sits in STN.
    const tip = new THREE.Vector3(-0.18, -1.95, 0.3)
    const top = new THREE.Vector3(1.25, 4.9, 0.9)
    const axis = top.clone().sub(tip)
    const length = axis.length()
    const lead = new THREE.Group()
    lead.position.copy(tip)
    lead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())
    const rod = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, length, 6, 20), new THREE.MeshStandardMaterial({ color: '#f4f5fc', roughness: 0.35 }))
    rod.position.y = length / 2
    lead.add(rod)
    this.contact = new THREE.MeshStandardMaterial({ color: '#8f88b8', roughness: 0.3, metalness: 0.2 })
    for (let i = 0; i < 4; i++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.22, 24), i === 1 ? this.contact : new THREE.MeshStandardMaterial({ color: '#8f88b8', roughness: 0.3, metalness: 0.2 }))
      band.position.y = 0.1 + i * 0.36
      lead.add(band)
    }
    const glow = document.createElement('canvas')
    glow.width = glow.height = 128
    const ctx = glow.getContext('2d')!
    const fall = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    fall.addColorStop(0, 'rgba(240,162,2,1)')
    fall.addColorStop(0.45, 'rgba(240,162,2,.6)')
    fall.addColorStop(1, 'rgba(240,162,2,0)')
    ctx.fillStyle = fall
    ctx.fillRect(0, 0, 128, 128)
    const map = new THREE.CanvasTexture(glow)
    map.colorSpace = THREE.SRGBColorSpace
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, depthWrite: false }))
    this.halo.position.y = 0.46
    lead.add(this.halo)
    this.scene.add(lead)

    const above = (b: number, x: number, y: number) => new THREE.Vector3(NUCLEI[b].at[0] + x, NUCLEI[b].at[1] + y, 0)
    this.anchors = {
      cortex: new THREE.Vector3(-3.2, 3.4, 0), th: above(0, -2.2, 0.35), stn: above(1, -1.75, 0),
      gpe: above(2, 1.65, 0.75), gpi: above(3, 1.15, -1.95), lead: new THREE.Vector3(2.35, 3.4, 0.8),
    }
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    this.resize()
    this.raf = requestAnimationFrame(this.draw)
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    // Keep the whole circuit in frame on narrow screens.
    this.camera.fov = Math.min(58, Math.max(34, 34 * (0.95 / this.camera.aspect)))
    // On wide screens the headline sits left of the circuit, so shift the view to the right.
    if (w > 820) this.camera.setViewOffset(w, h, -w * 0.13, 0, w, h)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }

  spikes(pairs: number[], cortexFired: boolean) {
    const now = this.clock.getElapsed()
    for (let i = 0; i < pairs.length; i += 2) {
      const c = pairs[i]
      this.heat[c] = 1
      // Let a drawn spike finish its trip before the next one starts on the same axon.
      if (now - this.fired[c] > FLIGHT) this.fired[c] = now
    }
    if (cortexFired) this.fired[this.n * 4] = now
  }

  /** `level` is pulse rate times amplitude, 0 to 1. */
  stimulate(level: number) {
    this.stim = level
  }

  private readonly draw = () => {
    this.raf = requestAnimationFrame(this.draw)
    this.clock.update()
    const dt = Math.min(0.05, this.clock.getDelta())
    const now = this.clock.getElapsed()
    const c = new THREE.Color()
    const fade = Math.exp(-dt / 0.11)
    for (let i = 0; i < this.heat.length; i++) {
      this.heat[i] *= fade
      this.cells.setColorAt(i, c.copy(this.rest[i]).lerp(this.bright[i], this.heat[i]))
    }
    this.cells.instanceColor!.needsUpdate = true
    this.axons.uniforms.now.value = now
    const goal = this.stim > 0.01 ? 0.3 + 0.5 * Math.min(1, this.stim) : 0
    const mat = this.halo.material
    mat.opacity += (goal - mat.opacity) * Math.min(1, dt * 5)
    this.halo.scale.setScalar(2 + 1.4 * Math.min(1, this.stim) + 0.12 * Math.sin(now * 5))
    this.contact.color.set('#8f88b8').lerp(c.set('#f0a202'), Math.min(1, mat.opacity * 2))
    const az = this.controls.getAzimuthalAngle()
    if (az > 0.38) this.controls.autoRotateSpeed = Math.abs(this.controls.autoRotateSpeed)
    if (az < -0.38) this.controls.autoRotateSpeed = -Math.abs(this.controls.autoRotateSpeed)
    this.controls.update(dt)
    this.renderer.render(this.scene, this.camera)
    const { clientWidth: w, clientHeight: h } = this.host
    const p = new THREE.Vector3()
    for (const key of Object.keys(this.anchors) as LabelKey[]) {
      const el = this.labels[key]
      if (!el) continue
      p.copy(this.anchors[key]).project(this.camera)
      const half = el.offsetWidth / 2
      const x = Math.min(w - half - 8, Math.max(half + 8, ((p.x + 1) / 2) * w))
      const near = w < 640 && key === 'th' ? 62 : 0 // on phones the label sits under the thalamus
      const y = near + Math.min(h - 24, Math.max(24, ((1 - p.y) / 2) * h))
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.observer.disconnect()
    this.controls.dispose()
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
        o.geometry.dispose()
        ;[o.material].flat().forEach((x) => x.dispose())
      }
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
