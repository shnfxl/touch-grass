import { Controller } from "@hotwired/stimulus"
import * as THREE from "three"

const INTRO = 0, GROWING = 1, GARDEN = 2, TOUCHED = 3
const UI_LOADING = "loading"
const UI_INTRO = "intro"
const UI_INTERACTIVE = "interactive"
const UI_COMPLETED = "completed"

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
    "canvas", "sky", "stars", "intro", "introTitle", "leftHand", "rightHand",
    "sprout", "introHint", "flash", "hand", "soundBtn", "soundIcon",
    "forUser", "hint", "confirmation", "message", "stats", "tweetBtn",
    "copied", "fallback", "footer", "footerLink"
  ]
  static values = { forUser: String }

  connect() {
    this.phase = INTRO
    this.uiState = UI_LOADING
    this.mouseX = window.innerWidth / 2
    this.mouseY = window.innerHeight / 2
    this.soundEnabled = false
    this.setExternalLinksEnabled(false)

    if (!this.webglSupported()) {
      this.fallbackTarget.classList.remove("hidden")
      this.introTarget.style.display = "none"
      this.uiState = UI_INTERACTIVE
      return
    }

    try {
      this.initScene()
      this.initGrass()
      this.initParticles()
      this.initAmbientParticles()
      this.initAudio()
      this.generateStars()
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
    this.stopAmbientWind()
    this.disposeScene()
    if (this.renderer) this.renderer.dispose()
    if (this.audioCtx) this.audioCtx.close()
    this.unbindEvents()
    this.introTimeouts?.forEach(clearTimeout)
  }

  webglSupported() {
    try {
      const c = document.createElement("canvas")
      return !!(c.getContext("webgl2") || c.getContext("webgl"))
    } catch { return false }
  }

  // ─── AUDIO ───

  initAudio() {
    // Lazy-init AudioContext on first user interaction (browser policy)
    this.audioCtx = null
  }

  ensureAudioCtx() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    }
    if (this.audioCtx.state === "suspended") this.audioCtx.resume()
  }

  playGrassRustle() {
    if (!this.soundEnabled) return
    this.ensureAudioCtx()
    const ctx = this.audioCtx
    const now = ctx.currentTime

    // Synthesized grass rustle: filtered noise burst
    const duration = 1.2
    const bufferSize = ctx.sampleRate * duration
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)

    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.15))
    }

    const source = ctx.createBufferSource()
    source.buffer = buffer

    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.frequency.value = 3000
    filter.Q.value = 0.5

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.15, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration)

    source.connect(filter).connect(gain).connect(ctx.destination)
    source.start(now)
    source.stop(now + duration)
  }

  playAmbientWind() {
    if (!this.soundEnabled || this.windPlaying) return
    this.ensureAudioCtx()
    const ctx = this.audioCtx

    // Gentle wind: very quiet filtered noise loop
    const bufferSize = ctx.sampleRate * 2
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1)
    }

    this.windSource = ctx.createBufferSource()
    this.windSource.buffer = buffer
    this.windSource.loop = true

    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.value = 400

    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0.03

    this.windSource.connect(filter).connect(this.windGain).connect(ctx.destination)
    this.windSource.start()
    this.windPlaying = true
  }

  stopAmbientWind() {
    if (this.windSource) {
      this.windSource.stop()
      this.windSource = null
      this.windPlaying = false
    }
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled
    this.soundIconTarget.textContent = this.soundEnabled ? "🔊" : "🔇"

    if (this.soundEnabled && this.phase >= GARDEN) {
      this.playAmbientWind()
    } else {
      this.stopAmbientWind()
    }
  }

  // ─── STARS ───

  generateStars() {
    const container = this.starsTarget
    container.innerHTML = ""
    const count = 60
    for (let i = 0; i < count; i++) {
      const star = document.createElement("div")
      star.className = "star"
      star.style.left = `${Math.random() * 100}%`
      star.style.top = `${Math.random() * 60}%`
      star.style.setProperty("--duration", `${2 + Math.random() * 4}s`)
      star.style.setProperty("--delay", `${Math.random() * 3}s`)
      star.style.setProperty("--min-opacity", `${0.05 + Math.random() * 0.1}`)
      star.style.setProperty("--max-opacity", `${0.3 + Math.random() * 0.4}`)
      if (Math.random() > 0.8) {
        star.style.width = "3px"
        star.style.height = "3px"
      }
      container.appendChild(star)
    }
  }

  // ─── INTRO SEQUENCE ───

  startIntro() {
    this.uiState = UI_INTRO
    this.introTimeouts = []
    const t = (fn, ms) => { this.introTimeouts.push(setTimeout(fn, ms)) }

    t(() => this.introTitleTarget.classList.replace("text-white/0", "text-white/60"), 200)

    // Hands reach toward each other
    t(() => {
      this.leftHandTarget.style.opacity = "1"
      this.leftHandTarget.style.transform = "translateX(-8px)"
      this.rightHandTarget.style.opacity = "1"
      this.rightHandTarget.style.transform = "translateX(8px)"
    }, 600)

    // Sprout appears in the gap
    t(() => { this.sproutTarget.style.opacity = "1" }, 1600)
    t(() => { this.introHintTarget.classList.replace("text-white/0", "text-white/30") }, 2400)
  }

  triggerTouch(e) {
    if (e.cancelable) e.preventDefault()
    e.stopPropagation()
    if (this.phase !== INTRO || this.uiState !== UI_INTRO) return
    this.phase = GROWING
    this.introTimeouts?.forEach(clearTimeout)

    // Hands close — fingertips touch the sprout
    this.leftHandTarget.style.transform = "translateX(5px)"
    this.rightHandTarget.style.transform = "translateX(-5px)"
    this.sproutTarget.style.transform = "scale(1.5)"
    this.sproutTarget.style.filter = "drop-shadow(0 0 30px rgba(100,220,100,1))"

    setTimeout(() => {
      this.flashTarget.style.opacity = "1"
      setTimeout(() => { this.flashTarget.style.opacity = "0" }, 400)
    }, 300)

    setTimeout(() => {
      this.introTarget.style.transition = "opacity 1s ease"
      this.introTarget.style.opacity = "0"
      this.introTarget.style.pointerEvents = "none"
    }, 600)

    setTimeout(() => {
      this.skyTarget.style.transition = "background 3s ease"
      this.skyTarget.style.background =
        "linear-gradient(180deg, #1a2a3a 0%, #2a3a4a 30%, #3a4a3a 60%, #1a1a12 100%)"
      // Fade stars as sky warms
      this.starsTarget.style.opacity = "0.15"
    }, 800)

    // Camera zoom target during growth
    this.cameraZoomTarget = 3.5
    this.growStart = performance.now() + 800
    setTimeout(() => this.enterGarden(), 3500)
  }

  enterGarden() {
    this.phase = GARDEN
    this.uiState = UI_INTERACTIVE
    this.element.classList.add("cursor-none")
    this.handTarget.style.opacity = "1"
    this.soundBtnTarget.style.opacity = "1"

    setTimeout(() => this.hintTarget.classList.replace("text-white/0", "text-white/35"), 300)

    if (this.hasForUserTarget) {
      this.forUserTarget.classList.replace("text-white/0", "text-white/40")
    }

    if (this.soundEnabled) this.playAmbientWind()
  }

  // ─── RESET ───

  reset() {
    this.phase = GARDEN
    this.uiState = UI_INTERACTIVE
    this.shown = false
    this.touchTime = null
    this.particleStart = null
    this.setExternalLinksEnabled(false)

    // Hide confirmation
    this.confirmationTarget.style.opacity = "0"
    this.confirmationTarget.classList.add("invisible")
    this.confirmationTarget.classList.add("pointer-events-none")

    // Show hand + hint again
    this.element.classList.add("cursor-none")
    this.handTarget.style.opacity = "1"
    setTimeout(() => this.hintTarget.classList.replace("text-white/0", "text-white/35"), 200)

    // Reset particles
    this.particleMat.opacity = 0
    const pos = this.particles.geometry.attributes.position
    for (let i = 0; i < this.particleData.length; i++) {
      pos.array[i * 3 + 1] = -1
    }
    pos.needsUpdate = true

    if (this.soundEnabled) this.playAmbientWind()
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

    const spot = new THREE.SpotLight(0xfff5e6, 150, 15, Math.PI / 5, 0.7)
    spot.position.set(0, 7, 2)
    this.scene.add(spot)

    this.scene.add(new THREE.AmbientLight(0x445566, 1.5))

    const rim = new THREE.PointLight(0x6699cc, 20, 10)
    rim.position.set(-3, 1.5, -2)
    this.scene.add(rim)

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

      obj.position.set(x, 0, z)
      obj.rotation.set(0, rotY, 0)
      obj.scale.set(1, 0.001, 1)
      obj.updateMatrix()
      this.grass.setMatrixAt(i, obj.matrix)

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
      positions[i * 3 + 1] = -1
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

  initAmbientParticles() {
    // Floating pollen/dust visible during garden phase
    const count = 25
    this.ambientData = []

    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 4
      const y = 0.3 + Math.random() * 2.5
      const z = (Math.random() - 0.5) * 4
      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z
      this.ambientData.push({
        baseX: x, baseY: y, baseZ: z,
        speedX: (Math.random() - 0.5) * 0.3,
        speedY: 0.1 + Math.random() * 0.2,
        phase: Math.random() * Math.PI * 2,
      })
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3))

    this.ambientMat = new THREE.PointsMaterial({
      color: 0xffffcc,
      size: 0.025,
      transparent: true,
      opacity: 0,
      sizeAttenuation: true,
    })

    this.ambientParticles = new THREE.Points(geo, this.ambientMat)
    this.scene.add(this.ambientParticles)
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
      this.shakeTime = performance.now()
      this.emitParticles()
      this.playGrassRustle()
      this.stopAmbientWind()

      // Haptic feedback on mobile
      if (navigator.vibrate) navigator.vibrate(30)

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

    // Hand cursor
    if (this.phase >= GARDEN) {
      this.handTarget.style.transform = `translate(${this.mouseX - 24}px, ${this.mouseY - 8}px)`
    }

    // Camera parallax + zoom + shake
    const nx = (this.mouseX / window.innerWidth) * 2 - 1
    const ny = (this.mouseY / window.innerHeight) * 2 - 1

    // Smooth zoom during growth phase
    const targetZ = this.cameraZoomTarget || 4.5
    this.camera.position.z += (targetZ - this.camera.position.z) * 0.02

    this.camera.position.x += (nx * 0.5 - this.camera.position.x) * 0.025
    this.camera.position.y += (2.5 - ny * 0.25 - this.camera.position.y) * 0.025

    // Screen shake on touch
    if (this.shakeTime) {
      const shakeElapsed = (now - this.shakeTime) / 1000
      if (shakeElapsed < 0.4) {
        const intensity = Math.exp(-shakeElapsed * 8) * 0.06
        this.camera.position.x += (Math.random() - 0.5) * intensity
        this.camera.position.y += (Math.random() - 0.5) * intensity
      }
    }

    this.camera.lookAt(0, 0, 0)

    // Grass
    const obj = new THREE.Object3D()
    const isGrowing = this.phase === GROWING && this.growStart
    const growElapsed = isGrowing ? (now - this.growStart) / 1000 : 0
    const touchElapsed = this.phase === TOUCHED ? (now - this.touchTime) / 1000 : 0

    for (let i = 0; i < this.blades.length; i++) {
      const b = this.blades[i]

      if (isGrowing || this.phase > GROWING) {
        if (b.currentHeight < b.height) {
          const gt = Math.max(0, growElapsed - b.growDelay)
          const progress = Math.min(gt / 0.8, 1)
          b.currentHeight = b.height * (1 - Math.pow(1 - progress, 3))
        }
      }

      const wind1 = Math.sin(time * 1.1 + b.phase) * 0.05
      const wind2 = Math.sin(time * 0.7 + b.phase * 1.3 + b.x * 2) * 0.03
      let swing = wind1 + wind2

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

    // Touch particles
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

    // Ambient floating particles (garden phase onward)
    if (this.phase >= GARDEN) {
      this.ambientMat.opacity += (0.5 - this.ambientMat.opacity) * 0.01
      const pos = this.ambientParticles.geometry.attributes.position
      for (let i = 0; i < this.ambientData.length; i++) {
        const d = this.ambientData[i]
        pos.array[i * 3] = d.baseX + Math.sin(time * d.speedX + d.phase) * 0.5
        pos.array[i * 3 + 1] = d.baseY + Math.sin(time * d.speedY + d.phase) * 0.3
        pos.array[i * 3 + 2] = d.baseZ + Math.cos(time * d.speedX * 0.7 + d.phase) * 0.3
      }
      pos.needsUpdate = true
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
    this.uiState = UI_COMPLETED
    this.element.classList.remove("cursor-none")
    this.handTarget.style.opacity = "0"

    this.messageTarget.textContent = MESSAGES[Math.floor(Math.random() * MESSAGES.length)]

    const shuffled = [...STATS].sort(() => Math.random() - 0.5).slice(0, 3)
    this.statsTarget.innerHTML = shuffled.map(s =>
      `<p class="stat-line text-white/40 text-xs md:text-sm tracking-wider font-mono">${s}</p>`
    ).join("")

    // Set tweet URL
    this.tweetBtnTarget.href = this.tweetHref()
    this.tweetBtnTarget.classList.remove("pointer-events-none")
    this.tweetBtnTarget.setAttribute("tabindex", "0")
    this.tweetBtnTarget.setAttribute("aria-disabled", "false")
    this.setExternalLinksEnabled(true)

    this.hintTarget.classList.replace("text-white/35", "text-white/0")

    setTimeout(() => {
      this.confirmationTarget.style.opacity = "1"
      this.confirmationTarget.classList.remove("invisible")
      this.confirmationTarget.classList.remove("pointer-events-none")
    }, 100)

    setTimeout(() => { this.statsTarget.style.opacity = "1" }, 400)
  }

  copyLink() {
    const url = this.shareUrl()
    navigator.clipboard.writeText(url).then(() => {
      this.copiedTarget.style.opacity = "1"
      setTimeout(() => { this.copiedTarget.style.opacity = "0" }, 2000)
    }).catch(() => {
      prompt("Copy this link:", url)
    })
  }

  fallbackTouch() {
    this.uiState = UI_COMPLETED
    this.setExternalLinksEnabled(true)
    const msg = MESSAGES[Math.floor(Math.random() * MESSAGES.length)]
    const stats = [...STATS].sort(() => Math.random() - 0.5).slice(0, 3)
    const tweetHref = this.tweetHref()
    this.fallbackTarget.innerHTML = `
      <p class="text-5xl mb-6">🌿</p>
      <p class="text-white text-2xl mb-3">${msg}</p>
      <div class="flex flex-col items-center gap-1 mb-6">
        ${stats.map(s => `<p class="stat-line text-white/40 text-xs font-mono tracking-wider">${s}</p>`).join("")}
      </div>
      <p class="text-white/30 text-xs mb-6 tracking-widest">you did it. you're free now.</p>
      <div class="flex items-center gap-3 mb-3">
        <a href="${tweetHref}" target="_blank" rel="noopener"
           class="cursor-pointer px-5 py-2.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-full text-sm tracking-wide transition-all flex items-center gap-2">
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
          post
        </a>
        <button data-action="click->grass-scene#copyLink" class="cursor-pointer px-5 py-2.5 bg-white/10 hover:bg-white/20 border border-white/15 rounded-full text-sm tracking-wide transition-all">
          copy link
        </button>
      </div>
      <p data-grass-scene-target="copied" class="text-white/30 text-xs mt-3 opacity-0 transition-opacity duration-300">copied!</p>
    `
  }

  shareUrl() {
    return `${window.location.origin}${window.location.pathname}${window.location.search}`
  }

  tweetHref() {
    const text = encodeURIComponent("I touched grass. 🌱")
    const url = encodeURIComponent(this.shareUrl())
    return `https://x.com/intent/tweet?text=${text}&url=${url}`
  }

  disposeScene() {
    this.disposeMesh(this.grass)
    this.disposeMesh(this.particles)
    this.disposeMesh(this.ambientParticles)
  }

  disposeMesh(mesh) {
    if (!mesh) return
    mesh.geometry?.dispose?.()

    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((m) => m?.dispose?.())
    } else {
      mesh.material?.dispose?.()
    }

    mesh.parent?.remove(mesh)
  }

  setExternalLinksEnabled(enabled) {
    if (this.hasFooterTarget) {
      this.footerTarget.classList.toggle("pointer-events-none", !enabled)
      this.footerTarget.classList.toggle("pointer-events-auto", enabled)
    }
    if (this.hasFooterLinkTarget) {
      this.footerLinkTarget.setAttribute("tabindex", enabled ? "0" : "-1")
      this.footerLinkTarget.setAttribute("aria-disabled", enabled ? "false" : "true")
    }
    if (this.hasTweetBtnTarget && this.uiState !== UI_COMPLETED) {
      this.tweetBtnTarget.classList.add("pointer-events-none")
      this.tweetBtnTarget.setAttribute("tabindex", "-1")
      this.tweetBtnTarget.setAttribute("aria-disabled", "true")
    }
  }
}
