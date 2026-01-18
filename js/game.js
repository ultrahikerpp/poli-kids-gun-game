/**
 * Poli Kids Gun Game - Core Logic
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- Game Constants & Config ---
const GAME_CONFIG = {
    gravity: 0.6,
    floorHeight: 60,
    winScore: 5
};

// --- Game State ---
let gameState = {
    currentStatus: 'MENU', // MENU, PLAYING, GAMEOVER
    p1: null,
    p2: null,
    projectiles: [],
    particles: [],
    score: { p1: 0, p2: 0 },
    assets: {} // To store preloaded images if any
};

// --- Classes ---

class Player {
    constructor(x, y, type, isBot = false) {
        this.x = x;
        this.y = y;
        this.width = 50;
        this.height = 80;
        this.type = type; // 'commando', 'sniper', 'gunner'
        this.isBot = isBot;

        // Stats based on type
        this.stats = this.getStats(type);

        this.hp = this.stats.hp;
        this.maxHp = this.stats.hp;

        this.vy = 0;
        this.vx = 0;
        this.onGround = false;
        this.jumpCount = 0; // For double jump
        this.facing = isBot ? -1 : 1; // 1 = right, -1 = left
        this.cooldown = 0;

        // Bot specific
        this.botTimer = 0;
        this.botAction = 'IDLE'; // IDLE, MOVE_LEFT, MOVE_RIGHT, SHOOT

        // Special Skills
        this.specialCooldown = 0;
        this.silencedTimer = 0;

        // Weapons
        this.weapon = 'GUN'; // GUN, KNIFE
    }

    getStats(type) {
        switch (type) {
            case 'sniper': return { hp: 80, speed: 4, color: '#a855f7', shootDelay: 60, dmg: 40, projSpeed: 15, projSize: 4 };
            case 'gunner': return { hp: 150, speed: 2, color: '#f97316', shootDelay: 10, dmg: 5, projSpeed: 8, projSize: 3 };
            case 'commando':
            default: return { hp: 100, speed: 5, color: '#3b82f6', shootDelay: 20, dmg: 10, projSpeed: 10, projSize: 5 };
        }
    }

    update() {
        if (this.hp <= 0) return;

        // Gravity
        this.vy += GAME_CONFIG.gravity;
        this.y += this.vy;

        // Floor collision
        if (this.y + this.height >= canvas.height - GAME_CONFIG.floorHeight) {
            this.y = canvas.height - GAME_CONFIG.floorHeight - this.height;
            this.vy = 0;
            this.onGround = true;
            this.jumpCount = 0; // Reset double jump
        } else {
            this.onGround = false;
        }

        // Horizontal Movement
        this.x += this.vx;

        // Boundaries
        if (this.x < 0) this.x = 0;
        if (this.x + this.width > canvas.width) this.x = canvas.width - this.width;

        // Cooldowns
        if (this.cooldown > 0) this.cooldown--;
        if (this.specialCooldown > 0) this.specialCooldown--;
        if (this.silencedTimer > 0) this.silencedTimer--;

        // Bot Logic
        if (this.isBot) this.updateBot();
    }

    updateBot() {
        this.botTimer++;

        // Simple AI
        if (this.botTimer > 60) {
            this.botTimer = 0;
            const rand = Math.random();
            if (rand < 0.3) this.botAction = 'MOVE_LEFT';
            else if (rand < 0.6) this.botAction = 'MOVE_RIGHT';
            else if (rand < 0.7) this.botAction = 'JUMP';
            else this.botAction = 'IDLE';
        }

        // Auto Shoot
        if (Math.random() < 0.05) { // 5% chance per frame to try shooting
            this.shoot();
        }

        // Execute Action
        if (this.botAction === 'MOVE_LEFT') {
            this.vx = -this.stats.speed;
        } else if (this.botAction === 'MOVE_RIGHT') {
            this.vx = this.stats.speed;
        } else if (this.botAction === 'JUMP') {
            if (this.onGround || this.jumpCount < 2) {
                this.jump();
                this.botAction = 'IDLE';
            }
        } else {
            this.vx = 0;
        }

        // Face Player
        // Determine enemy
        const enemy = gameState.p1; // Bot is P2
        if (enemy) {
            this.facing = (enemy.x > this.x) ? 1 : -1;
        }
    }

    draw() {
        if (this.hp <= 0) return;

        // Draw Player Body (Simple Rect for now, replace with assets later)
        ctx.fillStyle = this.stats.color;

        // Glow effect
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.stats.color;
        ctx.fillStyle = (this.silencedTimer > 0) ? '#555' : this.stats.color; // Grey out if silenced
        ctx.fillRect(this.x, this.y, this.width, this.height);

        // Weapon Indicator
        ctx.fillStyle = '#fff';
        if (this.weapon === 'KNIFE') {
            ctx.fillText('🔪', this.x + 15, this.y - 30);
        } else {
            // Maybe show weapon later
        }

        ctx.shadowBlur = 0;

        // Draw Face/Direction
        ctx.fillStyle = '#fff';
        const eyeX = (this.facing === 1) ? this.x + 30 : this.x + 10;
        ctx.fillRect(eyeX, this.y + 20, 10, 10);

        // Draw Health Bar above head
        const hpPercent = this.hp / this.maxHp;
        ctx.fillStyle = '#333';
        ctx.fillRect(this.x, this.y - 15, this.width, 10);
        ctx.fillStyle = (hpPercent > 0.5) ? '#22c55e' : (hpPercent > 0.2) ? '#eab308' : '#ef4444';
        ctx.fillRect(this.x, this.y - 15, this.width * hpPercent, 10);
    }

    move(dir) { // -1, 0, 1
        this.vx = dir * this.stats.speed;
        if (dir !== 0) this.facing = dir;
    }

    jump() {
        if (this.onGround || this.jumpCount < 2) {
            this.vy = -12; // Jump strength
            this.jumpCount++;
        }
    }

    shoot(isSpecial = false) {
        if (this.silencedTimer > 0 && this.weapon === 'GUN') return; // Silence only stops guns? Let's say yes for now, or maybe all attacks. Assuming gun only based on description.
        // Actually silence usually stops all "skills/attacks". Let's block both for balance unless requested otherwise.
        if (this.silencedTimer > 0) return;

        if (this.cooldown > 0 && !isSpecial) return;

        // Knife Attack
        if (this.weapon === 'KNIFE' && !isSpecial) {
            this.knifeAttack();
            return;
        }

        if (isSpecial && this.specialCooldown > 0) return; // Special Cooldown Check
        const startY = this.y + this.height / 2;

        let dmg = this.stats.dmg;
        let pSize = this.stats.projSize;
        let pSpeed = this.stats.projSpeed;

        if (isSpecial) {
            // Special: Strong hit (not one-hit kill)
            // Reduced from 1000 to 50 based on user request
            dmg = 50;
            pSize = 20;
            pSpeed = 20;
        }

        gameState.projectiles.push(new Projectile(
            startX,
            startY,
            this.facing * pSpeed,
            0,
            dmg,
            this.stats.color,
            pSize,
            this.isBot // ownerIsBot
        ));

        if (!isSpecial) this.cooldown = this.stats.shootDelay;
    }


}

class Projectile {
    constructor(x, y, vx, vy, dmg, color, size, ownerIsBot, effect = null) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.dmg = dmg;
        this.color = color;
        this.size = size;
        this.ownerIsBot = ownerIsBot;
        this.effect = effect;
        this.active = true;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Out of bounds
        if (this.x < 0 || this.x > canvas.width) {
            this.active = false;
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.closePath();
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.vx = (Math.random() - 0.5) * 10;
        this.vy = (Math.random() - 0.5) * 10;
        this.life = 1.0;
        this.decay = Math.random() * 0.05 + 0.02;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
    }

    draw() {
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, 4, 4);
        ctx.globalAlpha = 1.0;
    }
}

// --- Input Handling ---
const keys = {};

window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space') {
        if (gameState.p1) gameState.p1.shoot();
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

window.addEventListener('mousedown', (e) => {
    if (gameState.currentStatus !== 'PLAYING') return;
    if (e.button === 0) { // Left Click
        if (gameState.p1) gameState.p1.shoot();
    } else if (e.button === 2) { // Right Click
        if (gameState.p1) gameState.p1.shoot(true); // Special
    }
});

// Prevent context menu on right click
window.addEventListener('contextmenu', e => e.preventDefault());

// --- Main Functions ---

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);

function startGame(playerClass) {
    resize();

    // UI Updates
    document.getElementById('menu-overlay').classList.add('hidden'); // Hide menu
    document.getElementById('hud').classList.remove('hidden'); // Show HUD

    // Init Players
    // P1 (Left side)
    gameState.p1 = new Player(100, canvas.height - 150, playerClass, false);

    // P2 (Right side, Random class)
    const classes = ['commando', 'sniper', 'gunner'];
    const randomClass = classes[Math.floor(Math.random() * classes.length)];
    gameState.p2 = new Player(canvas.width - 150, canvas.height - 150, randomClass, true);

    gameState.score = { p1: 0, p2: 0 };
    updateScoreUI();
    gameState.projectiles = [];
    gameState.particles = [];
    gameState.currentStatus = 'PLAYING';

    loop();
}

function updateScoreUI() {
    const scoreDisplay = document.getElementById('score-display');
    scoreDisplay.innerText = `${gameState.score.p1} - ${gameState.score.p2}`;
}

function updateHealthUI() {
    if (!gameState.p1 || !gameState.p2) return;

    const p1Bar = document.getElementById('p1-health-bar');
    const p2Bar = document.getElementById('p2-health-bar');

    p1Bar.style.width = `${(gameState.p1.hp / gameState.p1.maxHp) * 100}%`;
    p2Bar.style.width = `${(gameState.p2.hp / gameState.p2.maxHp) * 100}%`;
}

function checkWin() {
    if (gameState.score.p1 >= GAME_CONFIG.winScore) {
        endGame('YOU WIN!');
    } else if (gameState.score.p2 >= GAME_CONFIG.winScore) {
        endGame('GAME OVER');
    }
}

function endGame(message) {
    gameState.currentStatus = 'GAMEOVER';

    const overlay = document.getElementById('menu-overlay');
    const menu = document.getElementById('class-select');
    const over = document.getElementById('game-over');
    const winnerText = document.getElementById('winner-text');

    overlay.classList.remove('hidden');
    menu.classList.add('hidden');
    over.classList.remove('hidden');
    setTimeout(() => {
        over.classList.remove('opacity-0', 'scale-90');
    }, 100);

    winnerText.innerText = message;
    if (message === 'YOU WIN!') {
        winnerText.classList.add('text-yellow-400');
        winnerText.classList.remove('text-red-500');
    } else {
        winnerText.classList.add('text-red-500');
        winnerText.classList.remove('text-yellow-400');
    }
}

function resetRound() {
    // Reset positions and HP
    gameState.p1.hp = gameState.p1.maxHp;
    gameState.p2.hp = gameState.p2.maxHp;
    gameState.p1.x = 100;
    gameState.p1.y = canvas.height - 150;
    gameState.p2.x = canvas.width - 150;
    gameState.p2.y = canvas.height - 150;
    gameState.projectiles = [];
}

function spawnParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
        gameState.particles.push(new Particle(x, y, color));
    }
}

// --- Game Loop ---

function update() {
    if (gameState.currentStatus !== 'PLAYING') return;

    // Player 1 Input
    if (gameState.p1) {
        if (keys['KeyA']) gameState.p1.move(-1);
        else if (keys['KeyD']) gameState.p1.move(1);
        else gameState.p1.vx = 0;

        if (keys['KeyW']) gameState.p1.jump();

        gameState.p1.update();
    }

    // Player 2
    if (gameState.p2) {
        gameState.p2.update();
    }

    // Body Collision Check (Touching deals damage)
    if (gameState.p1 && gameState.p2) {
        if (gameState.p1.x < gameState.p2.x + gameState.p2.width &&
            gameState.p1.x + gameState.p1.width > gameState.p2.x &&
            gameState.p1.y < gameState.p2.y + gameState.p2.height &&
            gameState.p1.y + gameState.p1.height > gameState.p2.y) {

            // Overlap detected: Deal 1 damage per frame
            gameState.p2.hp -= 1; // P2 takes damage

            // Visual feedback (optional)
            // spawnParticles(gameState.p2.x + gameState.p2.width/2, gameState.p2.y + gameState.p2.height/2, '#ff0000', 1);

            if (gameState.p2.hp <= 0) {
                gameState.score.p1++;
                updateScoreUI();
                checkWin();
                if (gameState.currentStatus === 'PLAYING') resetRound();
            }
        }
    }

    // Projectiles
    gameState.projectiles.forEach((p, index) => {
        p.update();
        if (!p.active) {
            gameState.projectiles.splice(index, 1);
            return;
        }

        // Collision Check
        let hit = false;
        // Check P2 (Enemy) if P1 shot
        if (!p.ownerIsBot && gameState.p2) {
            if (p.x > gameState.p2.x && p.x < gameState.p2.x + gameState.p2.width &&
                p.y > gameState.p2.y && p.y < gameState.p2.y + gameState.p2.height) {
                gameState.p2.hp -= p.dmg;
                hit = true;
                spawnParticles(p.x, p.y, gameState.p2.stats.color);

                if (p.effect === 'silence') {
                    gameState.p2.silencedTimer = 3600; // 60 seconds silence (1 min)
                }

                if (gameState.p2.hp <= 0) {
                    gameState.score.p1++;
                    updateScoreUI();
                    checkWin();
                    if (gameState.currentStatus === 'PLAYING') resetRound();
                }
            }
        }
        // Check P1 (Player) if Bot shot
        else if (p.ownerIsBot && gameState.p1) {
            if (p.x > gameState.p1.x && p.x < gameState.p1.x + gameState.p1.width &&
                p.y > gameState.p1.y && p.y < gameState.p1.y + gameState.p1.height) {
                gameState.p1.hp -= p.dmg;
                hit = true;
                spawnParticles(p.x, p.y, gameState.p1.stats.color);

                if (p.effect === 'silence') {
                    gameState.p1.silencedTimer = 3600; // 60 seconds silence (1 min)
                }

                if (gameState.p1.hp <= 0) {
                    gameState.score.p2++;
                    updateScoreUI();
                    checkWin();
                    if (gameState.currentStatus === 'PLAYING') resetRound();
                }
            }
        }

        if (hit) {
            gameState.projectiles.splice(index, 1);
        }
    });

    // Particles
    gameState.particles.forEach((p, index) => {
        p.update();
        if (p.life <= 0) gameState.particles.splice(index, 1);
    });

    updateHealthUI();
}

function draw() {
    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw Floor
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, canvas.height - GAME_CONFIG.floorHeight, canvas.width, GAME_CONFIG.floorHeight);

    // Draw Projectiles
    gameState.projectiles.forEach(p => p.draw());

    // Draw Players
    if (gameState.p1) gameState.p1.draw();
    if (gameState.p2) gameState.p2.draw();

    // Draw Particles
    gameState.particles.forEach(p => p.draw());
}

function loop() {
    if (gameState.currentStatus !== 'GAMEOVER') {
        requestAnimationFrame(loop);
    }
    update();
    draw();
}

// Initial Resize
resize();
