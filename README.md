<div align="center">

# 🐾 POW! Paws of War

### *A cozy-meets-comic 3D wizard cat adventure in your browser* ✨🍁

Meet **Meow** — a chubby little wizard cat with big paws, a crooked witch hat, and an even bigger heart.  
Defend the peaceful **Maple Leaf Valley** from silly skeletons, rowdy dogs, and towering bosses in a warm autumn world packed with punchy comic-book action!

<br />

<img src="docs/screenshots/menu.png" alt="POW! Paws of War Main Menu featuring Meow in Maple Leaf Valley" width="88%" />

</div>

---

## 🧶 About the Game

**POW! Paws of War** is a lighthearted 3D third-person *horde survivor* that runs right in your browser.  
Your weapons attack **automatically**, so you can focus on hopping around the valley, dashing through crowds, pouncing on baddies, scooping up glowing XP stars, and petting—er, *protecting*—your cozy autumn home.

### 🌟 What Makes It Purr-fect

- **🐱 Chubby Cat Energy:** Play as **Meow**, complete with bouncy secondary motion, cozy wizard robes, and a loyal twig wand.
- **🪄 Auto-Attack Magic & Evolutions:** Start with **Spear**, **Sword**, **Bow**, or **Mage Staff**, then unlock **10 total weapons** and **15 relics** to evolve into mighty forms like *Excalimeow* and *Star Staff*.
- **👑 Giant Bosses & New Biomes:** Every 5 waves brings a big boss (*Bone King*, *Cerberus*, *Lich Sorcerer*, *Bone Dragon*). Defeat them to unlock **5 scenic biomes** — *Flower Fields*, *Misty Swamp*, *Mesa Canyon*, *Snowy Tundra*, and *Sakura Grove* — plus the glowing *Crystal Cave*.
- **🌦️ Cozy Weather & Wild Disasters:** Watch day turn into night, stroll through rain or falling snow, and dodge surprise *Tornados*, *Tsunamis*, and *Meteor Showers*.
- **🎀 Yarn Shop & Cat Wardrobe:** Spend **Yarn (`🧶`)** mid-run for upgrades and Warm Milk, and collect Gold coins to dress Meow up in **31 adorable cosmetics** (hats, cloaks, fur patterns, accessories, and trails).
- **🌍 Play Your Way:** Supports Keyboard + Mouse, Touch controls on mobile/tablet, Gamepad, and **5 languages** (*English, Bahasa Indonesia, Español, Português, 日本語*).

---

## 🎮 Controls

| Action | Keyboard / Mouse | Mobile / Touch | Gamepad |
| :--- | :--- | :--- | :--- |
| **Move** | `WASD` / Arrow Keys | Left virtual joystick | Left stick |
| **Rotate Camera** | Mouse (`ALT` to lock/unlock cursor) | Drag right side of screen | Right stick |
| **Jump** | `Space` | Jump button | `A` |
| **Dash** | `Shift` | Dash button | `B` |
| **Pounce** | `Q` | Pounce button | `RT` |
| **Yarn Shop** | `B` | Shop button | — |
| **Start / Call Wave** | `N` | Start / Call button | — |
| **Pause** | `Esc` / `P` | Pause button | — |

> *Tip: Every keyboard key can be customized anytime under **Settings → Controls**.*

---

## 🛠️ Tech & Quick Start

All 3D models, comic cel/halftone shaders, and original chiptune music are generated directly in code — keeping the initial download super lightweight (~300 KB) with zero external 3D or audio packs.

- **Built with:** TypeScript, Three.js, Vite, WebGL2, Web Audio API
- **Leaderboard:** Works locally via `localStorage` out of the box, with optional global leaderboard support for Cloudflare Pages (`functions/api/leaderboard.js` + D1), Vercel (`api/leaderboard.js` + Upstash Redis), or PHP hosting (`public/api/leaderboard.php`).

### Run Locally (Node.js 18+)

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173` in a WebGL2-supported browser.

### Build for Production

```bash
npm run build
npm run preview
```

---

<div align="center">
  <sub>Made with 🐾 and autumn vibes — <b>POW! Paws of War</b></sub>
</div>
