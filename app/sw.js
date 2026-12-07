const CACHE_NAME = "uls-phonics-v36";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/worksheet.html",
  "/worksheet.css",
  "/styles.css",
  "/manifest.json",
  "/icon.svg",
  "/fonts/UKPreCursive.ttf",
  "/fonts/UKCursiveJoined.ttf",
  "/fonts/PlaywriteGBS.ttf",
  "/fonts/PlaywriteGBSGuides.ttf",
  "/fonts/PlaywriteGBJ.ttf",
  "/fonts/PlaywriteGBJGuides.ttf",
  "/src/app.js",
  "/src/audio.js",
  "/src/data.js",
  "/src/handwriting.js",
  "/src/mouth_svg.js",
  "/src/store.js",
  "/src/worksheet.js",
  "/src/views/drill.js",
  "/src/views/sounds.js",
  "/src/views/sounds_flashcards.js",
  "/src/views/sounds_quiz.js",
  "/src/views/sounds_wall.js",
  "/src/views/blend.js",
  "/src/views/build.js",
  "/src/views/pairs.js",
  "/src/views/aliens.js",
  "/src/views/tricky.js",
  "/src/views/write.js",
  "/src/views/drawer.js",
  "/data/curriculum_uls.json",
  "/data/phonemes_l1_zh.json",
  "/data/lexicon_decodable.json",
  "/data/lexicon_alien.json",
  "/data/minimal_pairs.json",
  "/data/cew_tricky_words.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => { })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return resp;
      });
    })
  );
});
