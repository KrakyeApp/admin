/**
 * The How To videos: short recordings of everyday tasks in Krakye.
 *
 * To publish a video, set its `videoUrl`. Either works:
 * - a YouTube link (an unlisted video is fine), e.g. https://www.youtube.com/watch?v=VIDEO_ID
 * - a direct video file, e.g. an .mp4 uploaded to Cloudinary
 * A guide without a video shows as Coming Soon.
 */
export interface HowToGuide {
  id: string;
  title: string;
  description: string;
  category: HowToCategory;
  videoUrl?: string;
  /** Length shown on the card, e.g. "2:30". */
  duration?: string;
}

export const HOW_TO_CATEGORIES = [
  'Getting Started',
  'Students',
  'Attendance',
  'Results',
  'Fees',
  'Staff',
  'Communication',
] as const;

export type HowToCategory = (typeof HOW_TO_CATEGORIES)[number];

export const HOW_TO_GUIDES: HowToGuide[] = [
  {
    id: 'set-up-year',
    title: 'How to Set Up an Academic Year and Its Terms',
    description: 'Create the year, add its terms with their dates, and mark holidays.',
    category: 'Getting Started',
  },
  {
    id: 'set-up-classes',
    title: 'How to Create Classes and Add Subjects',
    description: 'Create the classes for the year, give each a class teacher, and assign subjects and teachers.',
    category: 'Getting Started',
  },
  {
    id: 'register-student',
    title: 'How to Register a Student',
    description: "Add a new pupil with their details and photo, and link their parent or guardian.",
    category: 'Students',
  },
  {
    id: 'enroll-student',
    title: 'How to Enroll a Student in a Class',
    description: 'Place one pupil, or many at once, in a class for the academic year.',
    category: 'Students',
  },
  {
    id: 'move-class',
    title: "How to Move a Student to Another Class",
    description: "Change a pupil's class within the same academic year.",
    category: 'Students',
  },
  {
    id: 'promote',
    title: 'How to Promote Pupils to the Next Year',
    description: 'Promote the whole school, a class or chosen pupils, and let a pupil repeat.',
    category: 'Students',
  },
  {
    id: 'take-attendance',
    title: 'How to Take Attendance',
    description: "Mark a class's daily register, and what to do on a day there was no school.",
    category: 'Attendance',
  },
  {
    id: 'release-results',
    title: 'How to Review and Release Results',
    description: "Check a class's results, approve them and release them to parents.",
    category: 'Results',
  },
  {
    id: 'report-cards',
    title: 'How to View and Download Report Cards',
    description: "Open a pupil's report card and download it as a PDF.",
    category: 'Results',
  },
  {
    id: 'close-term',
    title: 'How to Close a Term',
    description: 'Check that everything is ready, then close the term.',
    category: 'Results',
  },
  {
    id: 'create-bills',
    title: 'How to Create Bills for a Term',
    description: "Set up the term's fees and bill each class.",
    category: 'Fees',
  },
  {
    id: 'record-payment',
    title: 'How to Record a Fee Payment',
    description: 'Record what a parent paid and print a receipt.',
    category: 'Fees',
  },
  {
    id: 'add-teacher',
    title: 'How to Add a Teacher',
    description: 'Invite a teacher, and give them their classes and subjects.',
    category: 'Staff',
  },
  {
    id: 'post-news',
    title: 'How to Post News for Parents and Staff',
    description: 'Write an announcement and choose who receives it.',
    category: 'Communication',
  },
  {
    id: 'parent-concerns',
    title: 'How to Respond to a Parent Concern',
    description: 'Read a concern a parent raised, update its status and reply.',
    category: 'Communication',
  },
];

/** The YouTube video id in a youtube.com or youtu.be link, if it is one. */
export function youTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') return parsed.pathname.slice(1) || null;
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') return parsed.searchParams.get('v');
      const match = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/);
      return match?.[1] ?? null;
    }
  } catch {
    // Not a URL.
  }
  return null;
}
