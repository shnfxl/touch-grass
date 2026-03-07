import { Controller } from "@hotwired/stimulus"
import * as THREE from "three"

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

export default class extends Controller {
  static targets = ["canvas", "hint", "confirmation", "message", "shareBtn", "copied", "fallback"]
  static values = { forUser: String }

  connect() {
    this.touched = false
    this.mouse = { x: 0, y: 0 }

    if (!this.webglSupported()) {
      this.fallbackTarget.classList.remove("hidden")
      return
    }

    this.initScene()
    this.initGrass()
    this.initHand()
    this.bindEvents()
    this.animate()
  }

  disconnect() {
    if (this.animationId) cancelAnimationFrame(this.animationId)
    if (this.renderer) this.renderer.dispose()
    this.unbindEvents()
  }

  webglSupported() {
    try {
      const c = document.createElement("canvas")
      return !!(c.getContext("webgl2") || c.getContext("webgl"))
    } catch { return false }
  }

  initScene() {
    const canvas = this.canvasTarget
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.setClearColor(0x0a0a0a)

    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.Fog(0x0a0a0a, 8, 20)

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 50)
    this.camera.position.set(0, 1.5, 5)
    this.camera.lookAt(0, 0.3, 0)

    // Lighting: dramatic, museum-like
    const ambient = new THREE.AmbientLight(0x333344, 0.5)
    this.scene.add(ambient)

    const spot = new THREE.SpotLight(0xffeedd, 2, 15, Math.PI / 5, 0.5)
    spot.position.set(2, 5, 3)
    spot.target.position.set(0, 0, 0)
    this.scene.add(spot)
    this.scene.add(spot.target)

    const rim = new THREE.PointLight(0x4488ff, 0.3, 10)
    rim.position.set(-3, 2, -2)
    this.scene.add(rim)

    // Ground plane
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 })
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.01
    this.scene.add(ground)
  }

  initGrass() {
    // Procedural grass: many thin blades using instanced mesh
    const bladeCount = 800
    const patchRadius = 1.2

    const bladeGeo = new THREE.BufferGeometry()
    // Simple blade shape: a narrow triangle
    const vertices = new Float32Array([
      -0.015, 0, 0,
       0.015, 0, 0,
       0.0,   0.25, 0,
    ])
    bladeGeo.setAttribute("position", new THREE.BufferAttribute(vertices, 3))
    bladeGeo.computeVertexNormals()

    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x2d6a1e,
      roughness: 0.8,
      side: THREE.DoubleSide,
    })

    this.grassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount)
    const dummy = new THREE.Object3D()
    this.grassData = []

    for (let i = 0; i < bladeCount; i++) {
      const angle = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * patchRadius
      const x = Math.cos(angle) * r
      const z = Math.sin(angle) * r
      const scale = 0.5 + Math.random() * 1.0
      const rotY = Math.random() * Math.PI

      dummy.position.set(x, 0, z)
      dummy.rotation.set(0, rotY, 0)
      dummy.scale.set(1, scale, 1)
      dummy.updateMatrix()
      this.grassMesh.setMatrixAt(i, dummy.matrix)

      // Vary color slightly
      const green = 0.25 + Math.random() * 0.2
      this.grassMesh.setColorAt(i, new THREE.Color(0.1, green, 0.05 + Math.random() * 0.05))

      this.grassData.push({ x, z, scale, rotY, baseSwing: Math.random() * Math.PI * 2 })
    }

    this.grassMesh.instanceColor.needsUpdate = true
    this.scene.add(this.grassMesh)

    // Small dirt mound under the grass
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(patchRadius, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 1.0 })
    )
    mound.scale.y = 0.15
    this.scene.add(mound)
  }

  initHand() {
    // Stylized low-poly hand: a flattened box for palm + cylinders for fingers
    this.handGroup = new THREE.Group()

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd4a574, roughness: 0.7 })

    // Palm
    const palm = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.08, 0.4),
      skinMat
    )
    palm.position.y = 0
    this.handGroup.add(palm)

    // Fingers
    const fingerPositions = [
      { x: -0.12, z: -0.25, len: 0.28 },
      { x: -0.04, z: -0.28, len: 0.32 },
      { x: 0.04, z: -0.27, len: 0.30 },
      { x: 0.12, z: -0.24, len: 0.26 },
    ]

    fingerPositions.forEach(f => {
      const finger = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.025, f.len, 4, 8),
        skinMat
      )
      finger.position.set(f.x, 0, f.z - f.len / 2)
      finger.rotation.x = Math.PI / 2
      this.handGroup.add(finger)
    })

    // Thumb
    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.028, 0.18, 4, 8),
      skinMat
    )
    thumb.position.set(-0.22, 0, -0.08)
    thumb.rotation.set(Math.PI / 2, 0, Math.PI / 5)
    this.handGroup.add(thumb)

    // Position hand reaching from top-right
    this.handGroup.position.set(1.2, 2.8, 0)
    this.handGroup.rotation.set(0.3, 0, -0.2)
    this.handRestY = 2.8
    this.handTouchY = 0.35

    this.scene.add(this.handGroup)
  }

  bindEvents() {
    this._onMouseMove = this.onMouseMove.bind(this)
    this._onTouchMove = this.onTouchMove.bind(this)
    this._onClick = this.onClick.bind(this)
    this._onResize = this.onResize.bind(this)

    window.addEventListener("mousemove", this._onMouseMove)
    window.addEventListener("touchmove", this._onTouchMove, { passive: true })
    this.canvasTarget.addEventListener("click", this._onClick)
    this.canvasTarget.addEventListener("touchend", this._onClick)
    window.addEventListener("resize", this._onResize)
  }

  unbindEvents() {
    window.removeEventListener("mousemove", this._onMouseMove)
    window.removeEventListener("touchmove", this._onTouchMove)
    this.canvasTarget.removeEventListener("click", this._onClick)
    this.canvasTarget.removeEventListener("touchend", this._onClick)
    window.removeEventListener("resize", this._onResize)
  }

  onMouseMove(e) {
    this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1
    this.mouse.y = (e.clientY / window.innerHeight) * 2 - 1
  }

  onTouchMove(e) {
    if (e.touches.length > 0) {
      this.mouse.x = (e.touches[0].clientX / window.innerWidth) * 2 - 1
      this.mouse.y = (e.touches[0].clientY / window.innerHeight) * 2 - 1
    }
  }

  onClick() {
    if (this.touched) return
    this.touched = true
    this.touchStartTime = performance.now()
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(window.innerWidth, window.innerHeight)
  }

  animate() {
    this.animationId = requestAnimationFrame(() => this.animate())
    const time = performance.now() * 0.001

    // Camera subtle parallax from mouse
    this.camera.position.x += (this.mouse.x * 0.3 - this.camera.position.x) * 0.02
    this.camera.position.y += (1.5 - this.mouse.y * 0.15 - this.camera.position.y) * 0.02
    this.camera.lookAt(0, 0.3, 0)

    // Animate grass blades swaying
    const dummy = new THREE.Object3D()
    const touchActive = this.touched
    const touchElapsed = touchActive ? (performance.now() - this.touchStartTime) / 1000 : 0

    for (let i = 0; i < this.grassData.length; i++) {
      const d = this.grassData[i]
      let swing = Math.sin(time * 1.5 + d.baseSwing) * 0.05

      // Extra sway when touched
      if (touchActive && touchElapsed < 2) {
        const dist = Math.sqrt(d.x * d.x + d.z * d.z)
        const wave = Math.sin(touchElapsed * 8 - dist * 3) * Math.max(0, 1 - touchElapsed) * 0.3
        swing += wave
      }

      dummy.position.set(d.x, 0, d.z)
      dummy.rotation.set(swing, d.rotY, swing * 0.5)
      dummy.scale.set(1, d.scale, 1)
      dummy.updateMatrix()
      this.grassMesh.setMatrixAt(i, dummy.matrix)
    }
    this.grassMesh.instanceMatrix.needsUpdate = true

    // Animate hand
    if (this.touched) {
      const t = Math.min(touchElapsed / 0.8, 1)
      // Ease out cubic
      const ease = 1 - Math.pow(1 - t, 3)
      this.handGroup.position.y = this.handRestY + (this.handTouchY - this.handRestY) * ease
      this.handGroup.position.x = 1.2 + (-0.0 - 1.2) * ease * 0.5
      this.handGroup.rotation.z = -0.2 + (0.1 - (-0.2)) * ease

      // Show confirmation after hand reaches grass
      if (t >= 1 && !this.confirmationShown) {
        this.showConfirmation()
      }
    } else {
      // Idle hand bobbing
      this.handGroup.position.y = this.handRestY + Math.sin(time * 0.8) * 0.05
      this.handGroup.position.x = 1.2 + this.mouse.x * 0.15
    }

    this.renderer.render(this.scene, this.camera)
  }

  showConfirmation() {
    this.confirmationShown = true
    const msg = MESSAGES[Math.floor(Math.random() * MESSAGES.length)]
    this.messageTarget.textContent = msg
    this.hintTarget.style.opacity = "0"

    setTimeout(() => {
      this.confirmationTarget.style.opacity = "1"
      this.confirmationTarget.classList.remove("pointer-events-none")
    }, 300)
  }

  copyLink() {
    const url = window.location.origin + window.location.pathname
    navigator.clipboard.writeText(url).then(() => {
      this.copiedTarget.style.opacity = "1"
      setTimeout(() => { this.copiedTarget.style.opacity = "0" }, 2000)
    }).catch(() => {
      // Fallback: select text
      prompt("Copy this link:", url)
    })
  }

  fallbackTouch() {
    const msg = MESSAGES[Math.floor(Math.random() * MESSAGES.length)]
    this.fallbackTarget.innerHTML = `
      <p class="text-4xl mb-4">🌿</p>
      <p class="text-white text-2xl mb-2">${msg}</p>
      <p class="text-white/50 text-sm mb-6">you did it. you're free now.</p>
      <button data-action="click->grass-scene#copyLink" class="px-6 py-3 bg-white/10 hover:bg-white/20 border border-white/20 rounded-full text-sm tracking-wide transition-all cursor-pointer">
        copy link &middot; send to a friend
      </button>
      <p data-grass-scene-target="copied" class="text-white/30 text-xs mt-3 opacity-0 transition-opacity duration-300">copied!</p>
    `
  }
}
