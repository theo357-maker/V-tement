const CACHE_NAME = 'theovet-v2.0.0';
const API_CACHE_NAME = 'theovet-api-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/manifest.json',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.28/jspdf.plugin.autotable.min.js',
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-firestore.js',
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/8.10.1/firebase-storage.js'
];

// Version de l'application - À modifier à chaque mise à jour
const APP_VERSION = '2.0.0';

// Installation
self.addEventListener('install', function(event) {
  console.log('Service Worker: Installation version', APP_VERSION);
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) {
        console.log('Service Worker: Mise en cache des fichiers');
        return cache.addAll(urlsToCache);
      })
      .then(() => {
        // Marquer l'installation de la version
        return self.clients.matchAll().then(clients => {
          clients.forEach(client => {
            client.postMessage({
              type: 'VERSION_INSTALLED',
              version: APP_VERSION
            });
          });
        });
      })
      .then(() => self.skipWaiting())
  );
});

// Activation
self.addEventListener('activate', function(event) {
  console.log('Service Worker: Activation version', APP_VERSION);
  
  event.waitUntil(
    caches.keys().then(function(cacheNames) {
      return Promise.all(
        cacheNames.map(function(cacheName) {
          // Supprimer les caches anciens
          if (cacheName !== CACHE_NAME && cacheName !== API_CACHE_NAME) {
            console.log('Service Worker: Suppression ancien cache', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
    .then(() => {
      // Prendre le contrôle immédiatement
      return self.clients.claim();
    })
    .then(() => {
      // Notifier tous les clients de la nouvelle version
      return self.clients.matchAll().then(clients => {
        clients.forEach(client => {
          client.postMessage({
            type: 'NEW_VERSION_ACTIVATED',
            version: APP_VERSION
          });
        });
      });
    })
  );
});

// Fetch avec stratégie cache-first pour les assets, network-first pour les données
self.addEventListener('fetch', function(event) {
  const request = event.request;
  const url = new URL(request.url);

  // Stratégie pour les données Firebase - toujours réseau d'abord
  if (url.href.includes('firestore.googleapis.com') || 
      url.href.includes('firebaseio.com')) {
    event.respondWith(
      fetch(request)
        .then(response => {
          // Cache la réponse pour usage hors ligne
          const responseClone = response.clone();
          caches.open(API_CACHE_NAME)
            .then(cache => cache.put(request, responseClone));
          return response;
        })
        .catch(() => {
          // Fallback au cache si hors ligne
          return caches.match(request);
        })
    );
    return;
  }

  // Stratégie pour les assets - cache d'abord
  if (request.destination === 'style' || 
      request.destination === 'script' || 
      request.destination === 'image') {
    event.respondWith(
      caches.match(request)
        .then(response => {
          if (response) {
            return response;
          }
          return fetch(request).then(response => {
            if (response.status === 200) {
              const responseClone = response.clone();
              caches.open(CACHE_NAME)
                .then(cache => cache.put(request, responseClone));
            }
            return response;
          });
        })
    );
    return;
  }

  // Stratégie par défaut
  event.respondWith(
    caches.match(request)
      .then(response => {
        return response || fetch(request);
      })
  );
});

// Gestion des messages depuis l'application
self.addEventListener('message', (event) => {
  const { type } = event.data;

  switch (type) {
    case 'SKIP_WAITING':
      self.skipWaiting();
      break;
      
    case 'GET_VERSION':
      event.ports[0].postMessage({
        type: 'VERSION_INFO',
        version: APP_VERSION
      });
      break;
      
    case 'CLEAR_CACHE':
      caches.delete(CACHE_NAME)
        .then(() => {
          event.ports[0].postMessage({
            type: 'CACHE_CLEARED'
          });
        });
      break;
  }
});