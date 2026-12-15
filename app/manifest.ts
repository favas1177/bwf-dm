import type { MetadataRoute } from 'next'

// Lets people add BWF-DM to their phone's home screen, where it opens like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BWF-DM', short_name: 'BWF-DM', description: 'Send a DM to everyone who comments your keyword',
    start_url: '/', display: 'standalone', background_color: '#0a0a0a', theme_color: '#0a0a0a',
    icons: [
      { src: '/icons/192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
