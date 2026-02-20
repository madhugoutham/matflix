/**
 * Matflix - Video Data
 *
 * This file contains video data for the Matflix streaming interface.
 * Videos are loaded from the /videos folder. Place your .mp4, .webm,
 * or .mov files there and they will appear in the interface.
 */

// Supported video extensions
const SUPPORTED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v'];

// Thumbnail placeholder images for categories
const THUMBNAIL_PLACEHOLDERS = [
  'https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=400&q=80',
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=400&q=80',
  'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=400&q=80',
  'https://images.unsplash.com/photo-1533158307587-828f0a76ef46?w=400&q=80',
  'https://images.unsplash.com/photo-1440404653325-ab127d49abc1?w=400&q=80',
  'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=400&q=80',
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=400&q=80',
  'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=400&q=80',
  'https://images.unsplash.com/photo-1514565131-fce0801e5785?w=400&q=80',
  'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=400&q=80',
  'https://images.unsplash.com/photo-1454789548928-9efd52dc4031?w=400&q=80',
  'https://images.unsplash.com/photo-1502759683299-cdcd6974244f?w=400&q=80'
];

/**
 * Convert a filename to a display title
 * e.g. "my-awesome-movie.mp4" -> "My Awesome Movie"
 */
function fileNameToTitle(filename) {
  // Remove extension
  let name = filename;
  for (const ext of SUPPORTED_VIDEO_EXTENSIONS) {
    if (name.toLowerCase().endsWith(ext)) {
      name = name.slice(0, -ext.length);
      break;
    }
  }
  // Replace hyphens, underscores, dots with spaces, then title-case
  return name
    .replace(/[-_.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Get a random thumbnail from the placeholders
 */
function getRandomThumbnail(index) {
  return THUMBNAIL_PLACEHOLDERS[index % THUMBNAIL_PLACEHOLDERS.length];
}

/**
 * Generate a random match percentage between 80-99
 */
function getRandomMatch() {
  return `${Math.floor(Math.random() * 20) + 80}%`;
}

// Default video data (used when no local videos are found)
const videoData = {
  featured: {
    id: 'featured-1',
    title: 'Your Movie Collection',
    description: 'Welcome to Matflix, your personal streaming service. Add your favorite movies and TV shows to the videos folder and they will appear here ready to play.',
    thumbnail: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1920&q=80',
    backdrop: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1920&q=80',
    video: '',
    year: '2024',
    rating: 'PG-13',
    duration: '',
    match: '98%',
    genres: ['Your', 'Local', 'Videos']
  },
  categories: []
};

/**
 * Scan the videos/ folder and build video entries.
 * Since browsers can't scan directories directly, we use a
 * videos.json manifest file OR try common filenames.
 *
 * The recommended approach: place videos in /videos/ folder,
 * and the app will try to load them via the scanLocalVideos() function.
 */
async function scanLocalVideos() {
  const videos = [];

  // Try loading videos.json manifest (served dynamically by Matflix server)
  try {
    const response = await fetch('videos/videos.json');
    if (response.ok) {
      const manifest = await response.json();
      if (Array.isArray(manifest)) {
        manifest.forEach((entry, i) => {
          const isObject = typeof entry === 'object' && entry !== null;
          const e = isObject ? entry : {};
          const filename = e.file || entry;
          const status = e.status || 'ready';

          videos.push({
            id: `local-${i}`,
            title: e.title || fileNameToTitle(filename),
            thumbnail: e.thumbnail || getRandomThumbnail(i),
            video: `videos/${filename}`,
            duration: e.duration || '',
            year: e.year || '2024',
            match: getRandomMatch(),
            genres: e.genres || ['Local Video'],
            conversionStatus: status,
            originalFile: e.originalFile || filename,
            qualities: e.qualities || null,
            sourceQuality: e.sourceQuality || null,
            currentQuality: e.currentQuality || null,
            isHDR: e.isHDR || false,
            audioChannels: e.audioChannels || 2,
            width: e.width || 0,
            height: e.height || 0
          });
        });
      }
      return videos;
    }
  } catch (e) {
    // No manifest available
  }

  return videos;
}

/**
 * Initialize video data by scanning local files
 */
async function initVideoData() {
  const localVideos = await scanLocalVideos();

  if (localVideos.length > 0) {
    // Set first video as featured
    const featured = localVideos[0];
    videoData.featured = {
      id: featured.id,
      title: featured.title,
      description: `Now playing on Matflix: ${featured.title}. Enjoy your personal movie collection.`,
      thumbnail: featured.thumbnail,
      backdrop: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1920&q=80',
      video: featured.video,
      year: featured.year,
      rating: featured.sourceQuality || 'HD',
      duration: featured.duration,
      match: featured.match,
      genres: featured.genres,
      // Pass through quality metadata
      qualities: featured.qualities,
      sourceQuality: featured.sourceQuality,
      currentQuality: featured.currentQuality,
      isHDR: featured.isHDR,
      audioChannels: featured.audioChannels,
      originalFile: featured.originalFile,
      conversionStatus: featured.conversionStatus
    };

    // Split videos into categories
    const allVideos = localVideos;
    const chunkSize = Math.max(4, Math.ceil(allVideos.length / 3));

    const categories = [];

    if (allVideos.length > 0) {
      categories.push({
        id: 'all-videos',
        title: 'All Videos',
        videos: allVideos
      });
    }

    if (allVideos.length > chunkSize) {
      categories.push({
        id: 'recently-added',
        title: 'Recently Added',
        videos: allVideos.slice(0, chunkSize)
      });
    }

    if (allVideos.length > chunkSize * 2) {
      categories.push({
        id: 'more-videos',
        title: 'More to Watch',
        videos: allVideos.slice(chunkSize)
      });
    }

    videoData.categories = categories;
  } else {
    // No local videos found - show placeholder content
    videoData.categories = [
      {
        id: 'getting-started',
        title: 'Getting Started',
        videos: [
          {
            id: 'placeholder-1',
            title: 'Add Your First Video',
            thumbnail: THUMBNAIL_PLACEHOLDERS[0],
            video: '',
            duration: '',
            year: '2024',
            match: '99%',
            genres: ['Tutorial']
          },
          {
            id: 'placeholder-2',
            title: 'Drop Videos Here',
            thumbnail: THUMBNAIL_PLACEHOLDERS[1],
            video: '',
            duration: '',
            year: '2024',
            match: '95%',
            genres: ['Getting Started']
          },
          {
            id: 'placeholder-3',
            title: 'Supports MP4 WebM MOV',
            thumbnail: THUMBNAIL_PLACEHOLDERS[2],
            video: '',
            duration: '',
            year: '2024',
            match: '92%',
            genres: ['Info']
          },
          {
            id: 'placeholder-4',
            title: 'Or Create videos.json',
            thumbnail: THUMBNAIL_PLACEHOLDERS[3],
            video: '',
            duration: '',
            year: '2024',
            match: '90%',
            genres: ['Advanced']
          },
          {
            id: 'placeholder-5',
            title: 'Use A Local Server',
            thumbnail: THUMBNAIL_PLACEHOLDERS[4],
            video: '',
            duration: '',
            year: '2024',
            match: '88%',
            genres: ['Tip']
          }
        ]
      }
    ];
  }

  return videoData;
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { videoData, initVideoData, scanLocalVideos };
}
