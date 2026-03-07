import { Controller } from "@hotwired/stimulus"
import * as THREE from "three"

// Phase state machine
const INTRO = 0, GROWING = 1, GARDEN = 2, TOUCHED = 3

const MESSAGES = [
  "you touched grass.",
  "grass: touched.",
  "congrats, you're healed.",
  "nature accepted you.",
  "you did it. go outside next.",
  "the grass touched back.",
  "achievement unlocked: grass.",
  "serotonin restored.",
  "your screen time doesn't count this.",
  "the prophecy is fulfilled.",
]

const STATS = [
  "mental health        +3",
  "internet toxicity    −20",
  "vitamin D            acquired",
  "cortisol             −15%",
  "serotonin            +42",
  "screen time          paused",
  "inner peace          loading...",
  "grass certification  earned",
]

export default class extends Controller {
  static targets = [
    "canvas", "sky", "intro", "introTitle", "leftHand", "rightHand",
    "sprout", "introHint", "flash", "hand", "forUser", "hint",
    "confirmation", "message", "stats", "copied", "fallback"
  ]
  static values = { forUser: String }

  connect() {
    this.phase = INTRO
    this.mouseX = window.innerWidth / 2
    this.mouseY = window.innerHeight / 2

    if (!this.webglSupported()) {
      this.fallbackTarget.classList.remove("hidden")
      this.introTarget.style.display = "none"
      return
    }

    try {
      this.initScene()
      this.initGrass()
      this.initParticles()
      this.bindEvents()
      this.startIntro()
      this.animate()
    } catch (e) {
      console.error("Touch Grass:", e)
      this.fallbackTarget.classList.remove("hidden")
      this.introTarget.style.display = "none"
    }
  }

  disconnect() {
    if (this.animationId) cancelAnimationFrame(this.animationId)
    if (this.renderer) this.renderer.dispose()
    this.unbindEvents()
    this.introTimeouts?.forEach(clearTimeout)
  }

  webglSupported() {
    try {
      const c = document.createElement("canvas")
      return !!(c.getContext("webgl2") || c.getContext("webgl"))
    } catch { return false }
  }

  // ─── INTRO SEQUENCE ───

  startIntro() {
    this.introTimeouts = []
    const t = (fn, ms) => { this.introTimeouts.push(setTimeout(fn, ms)) }

    // Title fades in
    t(() => this.introTitleTarget.classList.replace("text-white/0", "text-white/60"), 200)

    // Hands slide in
    t(() => {
      this.leftHandTarget.style.opacity = "1"
      this.leftHandTarget.style.transform = "translateX(-50px)"
      this.rightHandTarget.style.opacity = "1"
      this.rightHandTarget.style.transform = "translateX(50px) scaleX(-1)"
    }, 600)

    // Sprout appears
    t(() => { this.sproutTarget.style.opacity = "1" }, 1400)

    // Hint appears
    t(() => { this.introHintTarget.classList.replace("text-white/0", "text-white/30") }, 2200)
  }

  triggerTouch(e) {
    e.preventDefault()
    if (this.phase !== INTRO) return
    this.phase = GROWING
    this.introTimeouts?.forEach(clearTimeout)

    // Hands close in
    this.leftHandTarget.style.transform = "translateX(-15px)"
    this.rightHandTarget.style.transform = "translateX(15px) scaleX(-1)"
    this.sproutTarget.style.transform = "scale(1.4)"

    // Green flash
    setTimeout(() => {
      this.flashTarget.style.opacity = "1"
      setTimeout(() => { this.flashTarget.style.opacity = "0" }, 400)
    }, 300)

    // Fade intro out
    setTimeout(() => {
      this.introTarget.style.transition = "opacity 1s ease"
      this.introTarget.style.opacity = "0"
      this.introTarget.style.pointerEvents = "none"
    }, 600)

    // Warm up the sky
    setTimeout(() => {
      this.skyTarget.style.transition = "background 3s ease"
      this.skyTarget.style.background =
        "linear-gradient(180deg, #1a2a3a 0%, #2a3a4a 30%, #3a4a3a 60%, #1a1a12 100%)"
    }, 800)

    // Start grass growth
    this.growStart = performance.now() + 800
    setTimeout(() => this.enterGarden(), 3500)
  }

  enterGarden() {
    this.phase = GARDEN
    this.element.classList.add("cursor-none")
    this.handTarget.style.opacity = "1"

    // Show hint
    setTimeout(() => this.hintTarget.classList.replace("text-white/0", "text-white/35"), 300)

    // Show for-user subtitle
    if (this.hasForUserTarget) {
      this.forUserTarget.classList.replace("text-white/0", "text-white/40")
    }
  }

  // ─── THREE.JS SCENE ───

  initScene() {
    const w = window.innerWidth
    const h = window.innerHeight

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvasTarget,
      antialias: true,
      alpha: true,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h)
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.FogExp2(0x0a0a12, 0.08)

    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 50)
    this.camera.position.set(0, 2.5, 4.5)
    this.camera.lookAt(0, 0, 0)

    // Warm sun from above-front
    const sun = new THREE.DirectionalLight(0xffeedd, 4)
    sun.position.set(2, 8, 4)
    sun.castShadow = true
    sun.shadow.mapSize.set(512, 512)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 20
    sun.shadow.camera.left = -3
    sun.shadow.camera.right = 3
    sun.shadow.camera.top = 3
    sun.shadow.camera.bottom = -3
    this.scene.add(sun)

    // Spotlight for dramatic focus
    const spot = new THREE.SpotLight(0xfff5e6, 150, 15, Math.PI / 5, 0.7)
    spot.position.set(0, 7, 2)
    this.scene.add(spot)

    // Ambient
    this.scene.add(new THREE.AmbientLight(0x445566, 1.5))

    // Rim
    const rim = new THREE.PointLight(0x6699cc, 20, 10)
    rim.position.set(-3, 1.5, -2)
    this.scene.add(rim)

    // Ground
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(8, 32),
      new THREE.MeshStandardMaterial({ color: 0x1a1a14, roughness: 1 })
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.01
    ground.receiveShadow = true
    this.scene.add(ground)
  }

  initGrass() {
    const count = 1500
    this.patchRadius = 1.2

    // Tapered blade geometry
    const geo = new THREE.BufferGeometry()
    const verts = new Float32Array([
      -0.018, 0, 0,   0.018, 0, 0,   0.004, 0.35, 0,
      -0.018, 0, 0,   0.004, 0.35, 0, -0.004, 0.35, 0,
    ])
    geo.setAttribute("position", new THREE.BufferAttribute(verts, 3))
    geo.computeVertexNormals()

    const mat = new THREE.MeshStandardMaterial({
      color: 0x3a9a2a,
      roughness: 0.7,
      side: THREE.DoubleSide,
    })

    this.grass = new THREE.InstancedMesh(geo, mat, count)
    this.grass.castShadow = true
    this.blades = []

    const obj = new THREE.Object3D()
    const col = new THREE.Color()

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * this.patchRadius
      const x = Math.cos(angle) * r
      const z = Math.sin(angle) * r
      const height = 0.5 + Math.random() * 1.4
      const rotY = Math.random() * Math.PI
      const dist = Math.sqrt(x * x + z * z)

      // Start at 0 scale for growth animation
      obj.position.set(x, 0, z)
      obj.rotation.set(0, rotY, 0)
      obj.scale.set(1, 0.001, 1)
      obj.updateMatrix()
      this.grass.setMatrixAt(i, obj.matrix)

      // Natural color variation
      const g = 0.35 + Math.random() * 0.3
      const rb = 0.06 + Math.random() * 0.06
      col.setRGB(rb, g, rb * 0.6)
      this.grass.setColorAt(i, col)

      this.blades.push({
        x, z, height, rotY, dist,
        phase: Math.random() * Math.PI * 2,
        growDelay: (dist / this.patchRadius) * 1.2,
        currentHeight: 0,
      })
    }

    this.grass.instanceMatrix.needsUpdate = true
    if (this.grass.instanceColor) this.grass.instanceColor.needsUpdate = true
    this.scene.add(this.grass)

    // Soil mound
    const soil = new THREE.Mesh(
      new THREE.SphereGeometry(this.patchRadius * 1.15, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 1 })
    )
    soil.scale.y = 0.1
    soil.receiveShadow = true
    this.scene.add(soil)
  }

  initParticles() {
    const count = 40
    this.particleData = []

    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 1.5
      positions[i * 3 + 1] = -1 // hidden below
      positions[i * 3 + 2] = (Math.random() - 0.5) * 1.5
      this.particleData.push({
        vx: (Math.random() - 0.5) * 0.015,
        vy: 0.008 + Math.random() * 0.015,
        vz: (Math.random() - 0.5) * 0.015,
      })
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))

    this.particleMat = new THREE.PointsMaterial({
      color: 0xbbff88,
      size: 0.04,
      transparent: true,
      opacity: 0,
      sizeAttenuation: true,
    })

    this.particles = new THREE.Points(geo, this.particleMat)
    this.scene.add(this.particles)
  }

  // ─── EVENTS ───

  bindEvents() {
    this._onMove = (e) => {
      const pt = e.touches ? e.touches[0] : e
      this.mouseX = pt.clientX
      this.mouseY = pt.clientY
    }

    this._onDown = (e) => {
      if (this.phase !== GARDEN) return
      const pt = e.touches ? e.touches[0] : e
      this.mouseX = pt.clientX
      this.mouseY = pt.clientY
      this.phase = TOUCHED
      this.touchTime = performance.now()
      this.emitParticles()

      // Hand squish
      const span = this.handTarget.querySelector("span")
      span.style.transform = "scaleX(-1) rotate(30deg) scale(1.3)"
      setTimeout(() => { span.style.transform = "scaleX(-1) rotate(30deg) scale(1)" }, 250)
    }

    this._onResize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(window.innerWidth, window.innerHeight)
    }

    window.addEventListener("mousemove", this._onMove)
    window.addEventListener("touchmove", this._onMove, { passive: true })
    this.canvasTarget.addEventListener("mousedown", this._onDown)
    this.canvasTarget.addEventListener("touchstart", this._onDown, { passive: true })
    window.addEventListener("resize", this._onResize)
  }

  unbindEvents() {
    window.removeEventListener("mousemove", this._onMove)
    window.removeEventListener("touchmove", this._onMove)
    this.canvasTarget.removeEventListener("mousedown", this._onDown)
    this.canvasTarget.removeEventListener("touchstart", this._onDown)
    window.removeEventListener("resize", this._onResize)
  }

  emitParticles() {
    const pos = this.particles.geometry.attributes.position
    for (let i = 0; i < this.particleData.length; i++) {
      pos.array[i * 3] = (Math.random() - 0.5) * 0.8
      pos.array[i * 3 + 1] = Math.random() * 0.3
      pos.array[i * 3 + 2] = (Math.random() - 0.5) * 0.8
    }
    pos.needsUpdate = true
    this.particleMat.opacity = 0.8
    this.particleStart = performance.now()
  }

  // ─── RENDER LOOP ───

  animate() {
    this.animationId = requestAnimationFrame(() => this.animate())
    const time = performance.now() * 0.001
    const now = performance.now()

    // Hand cursor follows mouse (garden + touched phases)
    if (this.phase >= GARDEN) {
      this.handTarget.style.transform = `translate(${this.mouseX - 24}px, ${this.mouseY - 8}px)`
    }

    // Camera
    const nx = (this.mouseX / window.innerWidth) * 2 - 1
    const ny = (this.mouseY / window.innerHeight) * 2 - 1
    this.camera.position.x += (nx * 0.5 - this.camera.position.x) * 0.025
    this.camera.position.y += (2.5 - ny * 0.25 - this.camera.position.y) * 0.025
    this.camera.lookAt(0, 0, 0)

    // Grass
    const obj = new THREE.Object3D()
    const isGrowing = this.phase === GROWING && this.growStart
    const growElapsed = isGrowing ? (now - this.growStart) / 1000 : 0
    const touchElapsed = this.phase === TOUCHED ? (now - this.touchTime) / 1000 : 0

    for (let i = 0; i < this.blades.length; i++) {
      const b = this.blades[i]

      // Growth animation
      if (isGrowing || this.phase > GROWING) {
        if (b.currentHeight < b.height) {
          const gt = Math.max(0, growElapsed - b.growDelay)
          const progress = Math.min(gt / 0.8, 1)
          b.currentHeight = b.height * (1 - Math.pow(1 - progress, 3)) // ease-out cubic
        }
      }

      // Wind sway
      const wind1 = Math.sin(time * 1.1 + b.phase) * 0.05
      const wind2 = Math.sin(time * 0.7 + b.phase * 1.3 + b.x * 2) * 0.03
      let swing = wind1 + wind2

      // Touch ripple
      if (this.phase === TOUCHED && touchElapsed < 3) {
        const ripple = Math.sin(touchElapsed * 12 - b.dist * 5)
          * Math.exp(-touchElapsed * 1.2) * 0.5
        swing += ripple
      }

      obj.position.set(b.x, 0, b.z)
      obj.rotation.set(swing, b.rotY, swing * 0.5)
      obj.scale.set(1, Math.max(b.currentHeight, 0.001), 1)
      obj.updateMatrix()
      this.grass.setMatrixAt(i, obj.matrix)
    }
    this.grass.instanceMatrix.needsUpdate = true

    // Particles drift
    if (this.particleStart) {
      const pe = (now - this.particleStart) / 1000
      if (pe < 4) {
        const pos = this.particles.geometry.attributes.position
        for (let i = 0; i < this.particleData.length; i++) {
          const d = this.particleData[i]
          pos.array[i * 3] += d.vx
          pos.array[i * 3 + 1] += d.vy
          pos.array[i * 3 + 2] += d.vz
        }
        pos.needsUpdate = true
        this.particleMat.opacity = Math.max(0, 0.8 - pe * 0.25)
      } else {
        this.particleMat.opacity = 0
      }
    }

    // Show confirmation
    if (this.phase === TOUCHED && touchElapsed > 0.8 && !this.shown) {
      this.showConfirmation()
    }

    this.renderer.render(this.scene, this.camera)
  }

  // ─── UI ───

  showConfirmation() {
    this.shown = true
    this.element.classList.remove("cursor-none")
    this.handTarget.style.opacity = "0"

    this.messageTarget.textContent = MESSAGES[Math.floor(Math.random() * MESSAGES.length)]

    // Pick 3 random stats
    const shuffled = [...STATS].sort(() => Math.random() - 0.5).slice(0, 3)
    this.statsTarget.innerHTML = shuffled.map(s =>
      `<p class="stat-line text-white/40 text-xs md:text-sm tracking-wider font-mono">${s}</p>`
    ).join("")

    this.hintTarget.classList.replace("text-white/35", "text-white/0")

    setTimeout(() => {
      this.confirmationTarget.style.opacity = "1"
      this.confirmationTarget.classList.remove("pointer-events-none")
    }, 100)

    setTimeout(() => { this.statsTarget.style.opacity = "1" }, 400)
  }

  copyLink() {
    const url = window.location.origin + window.location.pathname
    navigator.clipboard.writeText(url).then(() => {
      this.copiedTarget.style.opacity = "1"
      setTimeout(() => { this.copiedTarget.style.opacity = "0" }, 2000)
    }).catch(() => {
      prompt("Copy this link:", url)
    })
  }

  fallbackTouch() {
    const msg = MESSAGES[Math.floor(Math.random() * MESSAGES.length)]
    const stats = [...STATS].sort(() => Math.random() - 0.5).slice(0, 3)
    this.fallbackTarget.innerHTML = `
      <p class="text-5xl mb-6">🌿</p>
      <p class="text-white text-2xl mb-3">${msg}</p>
      <div class="flex flex-col items-center gap-1 mb-6">
        ${stats.map(s => `<p class="stat-line text-white/40 text-xs font-mono tracking-wider">${s}</p>`).join("")}
      </div>
      <p class="text-white/30 text-xs mb-6 tracking-widest">you did it. you're free now.</p>
      <button data-action="click->grass-scene#copyLink" class="cursor-pointer px-6 py-3 bg-white/10 hover:bg-white/20 border border-white/15 rounded-full text-sm tracking-wide transition-all">
        copy link · send to a friend
      </button>
      <p data-grass-scene-target="copied" class="text-white/30 text-xs mt-3 opacity-0 transition-opacity duration-300">copied!</p>
    `
  }
}
