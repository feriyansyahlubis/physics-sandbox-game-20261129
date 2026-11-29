// Dust, debris, smoke and sparks. Particles are pure decoration: they never
// touch the physics, they just make impacts, breaks and explosions readable.

/** A fresh particle list. */
export function createParticles() {
  return [];
}

/** Add one particle to the list. */
function addParticle(particles, particle) {
  if (particles.length > 500) particles.shift();
  particles.push(particle);
}

/** Puff of dust at an impact point; `strength` 0..1 scales count and speed. */
export function spawnDust(particles, x, y, strength) {
  const count = Math.round(3 + strength * 7);
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 20 + Math.random() * 90 * strength;
    addParticle(particles, {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0,
      maxLife: 0.4 + Math.random() * 0.4,
      size: 2 + Math.random() * 4,
      color: 'rgba(190, 175, 150, 0.7)',
      gravity: 160,
      shape: 'circle',
    });
  }
}

/** Wood chips when a plank or beam breaks or snaps. */
export function spawnChips(particles, x, y, color) {
  for (let i = 0; i < 10; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 180;
    addParticle(particles, {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 80,
      life: 0,
      maxLife: 0.6 + Math.random() * 0.5,
      size: 3 + Math.random() * 4,
      color,
      gravity: 900,
      shape: 'rect',
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 12,
    });
  }
}

/** Fireball, smoke and sparks for a bomb. */
export function spawnExplosion(particles, x, y) {
  for (let i = 0; i < 26; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 340;
    const hot = Math.random() < 0.6;
    addParticle(particles, {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      maxLife: hot ? 0.3 + Math.random() * 0.25 : 0.8 + Math.random() * 0.6,
      size: hot ? 4 + Math.random() * 8 : 8 + Math.random() * 14,
      color: hot ? (Math.random() < 0.5 ? '#ff9d2e' : '#ffd94d') : 'rgba(90, 85, 80, 0.55)',
      gravity: hot ? -120 : -40,
      shape: 'circle',
    });
  }
  for (let i = 0; i < 8; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 300 + Math.random() * 500;
    addParticle(particles, {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      maxLife: 0.25 + Math.random() * 0.2,
      size: 2,
      color: '#fff3b0',
      gravity: 500,
      shape: 'spark',
    });
  }
}

/** Golden sparkle when a challenge is completed. */
export function spawnCelebration(particles, x, y) {
  for (let i = 0; i < 40; i += 1) {
    const angle = (i / 40) * Math.PI * 2;
    const speed = 120 + Math.random() * 220;
    addParticle(particles, {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 160,
      life: 0,
      maxLife: 0.8 + Math.random() * 0.6,
      size: 3 + Math.random() * 4,
      color: ['#ffd94d', '#4fc3f7', '#58c472', '#ff8fb3'][i % 4],
      gravity: 500,
      shape: 'rect',
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 10,
    });
  }
}

/** Advance every particle; dead ones are dropped. */
export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const particle = particles[i];
    particle.life += dt;
    if (particle.life >= particle.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    particle.vy += particle.gravity * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    if (particle.shape === 'rect' && particle.spin) particle.angle += particle.spin * dt;
  }
}

/** Draw every particle on the canvas context. */
export function drawParticles(context, particles) {
  for (const particle of particles) {
    const fade = 1 - particle.life / particle.maxLife;
    context.globalAlpha = Math.max(0, fade);
    context.fillStyle = particle.color;
    if (particle.shape === 'rect') {
      context.save();
      context.translate(particle.x, particle.y);
      context.rotate(particle.angle || 0);
      context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.7);
      context.restore();
    } else if (particle.shape === 'spark') {
      context.fillRect(particle.x - particle.size / 2, particle.y - 1, particle.size * 3, 2);
    } else {
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size * fade + 0.5, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.globalAlpha = 1;
}
