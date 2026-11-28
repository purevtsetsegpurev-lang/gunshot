import type { Character, GameMode, GameState, QuestItem, StoryAct, UniverseConfig } from '../types';
import { makePortraitSvg } from '../avatars';
import { hydrateCharacterPsychology } from './character-psychology';
import {
  GOSSIP_GIRL_CHARACTER,
  HP_30_ACTS,
  HP_CHARACTERS,
  HP_CODEX_ENTRIES,
  HP_INITIAL_POSTS,
  HP_INITIAL_STORIES,
} from './hp-story';

export { GOSSIP_GIRL_CHARACTER };

export function ensureGossipGirlInCharacters(characters: Character[]): Character[] {
  const hydrated = characters.map((c) => hydrateCharacterPsychology(c));
  const hasGossipGirl = hydrated.some(
    (c) =>
      c.id === GOSSIP_GIRL_CHARACTER.id ||
      c.handle.trim().toLowerCase() === '@gossipgirl' ||
      c.name.trim().toLowerCase() === 'gossip girl',
  );
  if (hasGossipGirl) return hydrated;
  return [
    ...hydrated,
    hydrateCharacterPsychology({
      ...GOSSIP_GIRL_CHARACTER,
      relationshipScore: 0,
    }),
  ];
}

function makeGenericActs(universeName: string, leadHook: string): StoryAct[] {
  const titles = [
    'Day One Spotlight',
    'Viral Spark',
    'Inner Circle Friction',
    'The First Anonymous Leak',
    'Backstage Power Play',
    'Rivalry Goes Public',
    'Midnight Alliance',
    'Breakthrough Moment',
    'Mainstream Pressure',
    'Season Finale Crown',
  ];
  const questTemplates: Array<Array<{ label: string; type: QuestItem['type'] }>> = [
    [
      { label: 'Publish an opening post', type: 'post' },
      { label: 'Reply to a comment thread', type: 'reply' },
      { label: 'Like a feed post', type: 'like' },
      { label: 'Add a contact & send a DM', type: 'dm' },
    ],
    [
      { label: 'Share a Story update', type: 'story' },
      { label: 'Complete an Activity scene', type: 'activity' },
      { label: 'Post a hot take', type: 'post' },
      { label: 'Reply to someone in comments', type: 'reply' },
    ],
  ];

  return titles.map((title, idx) => {
    const actNumber = idx + 1;
    const template = questTemplates[idx % 2];
    return {
      actNumber,
      title,
      chapterGroup: `${universeName} · Season Arc`,
      summary:
        actNumber === 1
          ? leadHook
          : `Act ${actNumber} escalates the stakes across ${universeName}, testing alliances, public Reputation, and behind-the-scenes rivalries.`,
      quests: template.map((q, qIdx) => ({
        id: `${universeName.toLowerCase().replace(/[^a-z0-9]/g, '')}-a${actNumber}-q${qIdx + 1}`,
        label: q.label,
        type: q.type,
        targetCount: 1,
        currentCount: 0,
        completed: false,
      })),
    };
  });
}

const RAW_PREBUILT_UNIVERSES: UniverseConfig[] = [
  {
    id: 'harry-potter',
    name: 'Harry Potter Universe',
    tagline: '75-account Hogwarts student pulse, pure-blood dynasty & school newspapers',
    setting: 'Hogwarts Castle · Quidditch Pitch · Hogsmeade · Library Annex',
    aestheticAccent: '#6366F1',
    themeDescription:
      'You are Blair Waldorf, pure-blood heiress of the ancient House of Waldorf whose family name goes deep into wizarding history. Everyone at Hogwarts wants to get along with you—and Draco Malfoy and all of Slytherin acutely recognize and respect your elite pure-blood status.',
    defaultPlayerName: 'Blair Waldorf',
    defaultPlayerHandle: '@blairwaldorf',
    defaultPlayerRole: 'Pure-Blood Heiress · Ancient House of Waldorf',
    defaultPlayerBio:
      'pure-blood heiress of the ancient House of Waldorf. old magic, deep wizarding history, and everyone at Hogwarts wants a seat at my table.',
    storyPresets: [
      {
        label: 'Great Hall Candles',
        image: 'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
        caption: 'First night under the enchanted ceiling.',
      },
      {
        label: 'Black Lake Mist',
        image: 'https://i.pinimg.com/736x/79/4d/6b/794d6b00ec2c736eb10159d45f84536c.jpg',
        caption: 'Quiet before fifth-year chaos starts.',
      },
      {
        label: 'Three Broomsticks',
        image: 'https://i.pinimg.com/originals/63/4b/7c/634b7ca7d85d25b0949aa34a68a9c7e6.jpg',
        caption: 'Half the castle is eavesdropping at the corner booth.',
      },
    ],
    characters: HP_CHARACTERS,
    initialPosts: HP_INITIAL_POSTS,
    initialStories: HP_INITIAL_STORIES,
    acts: HP_30_ACTS,
    codexEntries: HP_CODEX_ENTRIES,
  },
  {
    id: 'celebrity-universe',
    name: 'Celebrity Universe',
    tagline: 'NYC-to-LA breakout star, studio wars & paparazzi pulse',
    setting: 'New York · Los Angeles · Sunset Tower · Cannes',
    aestheticAccent: '#EC4899',
    themeDescription:
      'New York indie theater darling turned A-list screen breakout navigating afterparties, studio rivalries, PR romances, and ruthless anonymous tabloid drops.',
    defaultPlayerName: 'Sloane Mercer',
    defaultPlayerHandle: '@sloanemercer',
    defaultPlayerRole: 'NYC-Born Breakout A-List Actor',
    defaultPlayerBio:
      'born in Manhattan, temporarily stuck in LA traffic. two premiere carpets this week and a publicist begging me to log off.',
    storyPresets: [
      {
        label: 'Sunset Tower Rooftop',
        image: 'https://i.pinimg.com/736x/1b/5d/81/1b5d8185d714ae804afc28e9cf15f9e0.jpg',
        caption: 'Post-premiere air hits different.',
      },
      {
        label: 'Studio Backlot',
        image: 'https://i.pinimg.com/736x/0a/a7/22/0aa722323e7d2a55a1c718332fcb6585.jpg',
        caption: 'Reshoots before the press tour.',
      },
    ],
    characters: [
      {
        id: 'celeb-julian',
        name: 'Julian Sterling',
        handle: '@juliansterling',
        role: 'Oscar-Nominated Co-Star',
        bio: 'method acting is fine until somebody screenshots your script notes.',
        avatar: makePortraitSvg('JS', '#18181B', '#1E293B', '#FBBF24'),
        personality: 'Charming, guarded, ultra-media-trained A-lister who secretly flirts in DMs while playing cool on main.',
        isNewsAccount: false,
        followers: 482000,
        reputation: 84,
        relationshipScore: 0,
        specialDynamic: 'Secret Crush',
        dmFrequency: 'high',
      },
      {
        id: 'celeb-nadia',
        name: 'Nadia Thorne',
        handle: '@nadiathorne',
        role: 'Pop-Culture Mogul & Rival Lead',
        bio: 'headlining coachella & your feed algorithm simultaneously.',
        avatar: makePortraitSvg('NT', '#701A75', '#18181B', '#F472B6'),
        personality: 'Ice-cold PR tactician, iconic one-liners, turns every red carpet seating chart into a cold war.',
        isNewsAccount: false,
        followers: 920000,
        reputation: 67,
        relationshipScore: 0,
        specialDynamic: 'Rivals',
        dmFrequency: 'medium',
      },
      {
        id: 'celeb-devon',
        name: 'Devon Brooks',
        handle: '@devon.directs',
        role: 'A24-Style Auteur Director',
        bio: 'shooting on 35mm only. stop texting during camera tests.',
        avatar: makePortraitSvg('DB', '#0F172A', '#334155', '#94A3B8'),
        personality: 'Deadpan cinephile mentor who rewards authentic artistry and hates manufactured scandal.',
        isNewsAccount: false,
        followers: 138000,
        reputation: 91,
        relationshipScore: 0,
        specialDynamic: 'Mentor',
        dmFrequency: 'low',
      },
      {
        id: 'celeb-maya',
        name: 'Maya Chen',
        handle: '@mayachen.pr',
        role: 'Crisis Publicist & Bestie',
        bio: 'do not post after midnight without texting me first.',
        avatar: makePortraitSvg('MC', '#065F46', '#0F172A', '#34D399'),
        personality: 'Fast-talking ride-or-die strategist who cleans up tabloid messes with dry humor.',
        isNewsAccount: false,
        followers: 64000,
        reputation: 88,
        relationshipScore: 0,
        specialDynamic: 'Best Friends',
        dmFrequency: 'high',
      },
      {
        id: 'celeb-theo',
        name: 'Theo Vance',
        handle: '@theovance.nyc',
        role: 'NYC Pop-Culture Podcaster & Critic',
        bio: 'dissecting celebrity PR stunts from a Williamsburg basement.',
        avatar: makePortraitSvg('TV', '#1E3A8A', '#09090B', '#60A5FA'),
        personality: 'Hyper-online commentary bro who quote-tweets blind items and drags fake PR relationships.',
        isNewsAccount: false,
        followers: 215000,
        reputation: 59,
        relationshipScore: 0,
        specialDynamic: 'Frenemies',
        dmFrequency: 'medium',
      },
      {
        id: 'celeb-chloe',
        name: 'Chloe Saint',
        handle: '@chloesaint',
        role: 'Runway Model & It-Girl',
        bio: 'soho espresso runs & front row whispers.',
        avatar: makePortraitSvg('CS', '#831843', '#09090B', '#F9A8D4'),
        personality: 'Effortlessly chaotic Manhattan socialite who knows everyone\'s real tea.',
        isNewsAccount: false,
        followers: 540000,
        reputation: 74,
        relationshipScore: 0,
        specialDynamic: 'Friends',
        dmFrequency: 'medium',
      },
      {
        id: 'celeb-news',
        name: 'Expres Pulse',
        handle: '@exprespulse',
        role: 'Anonymous Hollywood Blind Item Wire',
        bio: 'Anonymous tips · Chateau Marmont sightings · Red carpet seating leaks.',
        avatar: makePortraitSvg('EP', '#991B1B', '#09090B', '#FCA5A5'),
        personality: 'Relentless entertainment gossip desk publishing blind items and afterparty leaks.',
        isNewsAccount: true,
        followers: 1450000,
        reputation: 38,
        relationshipScore: 0,
        specialDynamic: 'Frenemies',
        dmFrequency: 'low',
      },
    ],
    initialPosts: [
      {
        id: 'celeb-post-1',
        authorId: 'celeb-news',
        isLeak: true,
        leakHeadline: 'BLIND ITEM: NYC Breakout Spotted Leaving Sunset Tower With A-List Co-Star',
        content:
          'EXCLUSIVE: Valet logs at Sunset Tower show a certain New York breakout slipping into the backseat with an Oscar-nominated co-star at 2:14 AM—five hours after their rival claimed they "barely spoke on set." Receipts incoming.',
        timestamp: '19m ago',
        dayNumber: 1,
        likes: 3420,
        isLikedByPlayer: false,
        comments: [
          {
            id: 'cc-1',
            authorId: 'celeb-nadia',
            text: 'the PR machine working overtime at 2am is honestly inspiring',
            timestamp: '14m ago',
            likes: 412,
          },
          {
            id: 'cc-2',
            authorId: 'celeb-maya',
            text: 'focus on your own album rollout babe, nobody asked the valet',
            timestamp: '10m ago',
            replyToCommentId: 'cc-1',
            replyToHandle: '@nadiathorne',
            likes: 589,
          },
          {
            id: 'cc-3',
            authorId: 'celeb-julian',
            text: 'maybe we were literally just running Tuesday\'s table read lines?? chill.',
            timestamp: '6m ago',
            likes: 730,
          },
          {
            id: 'cc-4',
            authorId: 'celeb-theo',
            text: '"running table read lines at 2:14am at Sunset Tower" okay buddy we believe you 😭',
            timestamp: '3m ago',
            replyToCommentId: 'cc-3',
            replyToHandle: '@juliansterling',
            likes: 912,
          },
        ],
      },
    ],
    initialStories: [
      {
        id: 'celeb-story-1',
        authorId: 'celeb-julian',
        image: 'https://i.pinimg.com/736x/d0/cf/0a/d0cf0a396a42b8f46cc8e800c6d10deb.jpg',
        caption: 'Still awake reading tomorrow\'s scene.',
        timestamp: '25m ago',
        viewedByPlayer: false,
      },
    ],
    acts: makeGenericActs(
      'Celebrity Universe',
      'Your breakout film drops this week while Expres Pulse watches every move you make.',
    ),
  },
  {
    id: 'twilight-universe',
    name: 'Twilight Universe',
    tagline: 'Rain-soaked Forks High, Olympic Coven secrets & pack tension',
    setting: 'Forks, Washington · La Push · Cullen Residence',
    aestheticAccent: '#0F766E',
    themeDescription:
      'Transfer from New York City landing in misty Forks, Washington where timeless immortals, coastal shapeshifters, and high school social feeds collide.',
    defaultPlayerName: 'Elena Hart',
    defaultPlayerHandle: '@elena.forks',
    defaultPlayerRole: 'NYC-to-Forks Transfer Junior',
    defaultPlayerBio:
      'moved from New York City to the wettest town in america. why does everyone at the corner table look like a luxury perfume ad.',
    storyPresets: [
      {
        label: 'Olympic Pines Fog',
        image: 'https://i.pinimg.com/736x/d8/f3/20/d8f320bbde267413affd45b6f947fbed.jpg',
        caption: 'Still getting used to the permanent fog.',
      },
      {
        label: 'La Push Driftwood',
        image: 'https://i.pinimg.com/736x/b1/c4/4f/b1c44ff1539ff0bdf447c903a3cf45ca.jpg',
        caption: 'Bonfire weather by the coast.',
      },
    ],
    characters: [
      {
        id: 'tw-edward',
        name: 'Edward Cullen',
        handle: '@edward.cullen',
        role: 'Olympic Coven · Biology Lab Partner',
        bio: 'debussy on vinyl, rain on cedar glass.',
        avatar: makePortraitSvg('EC', '#1E293B', '#09090B', '#FBBF24'),
        personality: 'Intense, poetic, hyper-protective, speaks with old-world restraint mixed with existential turmoil.',
        isNewsAccount: false,
        followers: 38400,
        reputation: 77,
        relationshipScore: 0,
        specialDynamic: 'Secret Crush',
        dmFrequency: 'high',
      },
      {
        id: 'tw-jacob',
        name: 'Jacob Black',
        handle: '@jake.lapush',
        role: 'La Push Pack · Garage Mechanic',
        bio: 'rebuilding a \'86 rabbit and telling terrible jokes on main.',
        avatar: makePortraitSvg('JB', '#7C2D12', '#1C1917', '#FDBA74'),
        personality: 'Warm, loyal, fiercely protective, impulsive when coven tension rises near La Push.',
        isNewsAccount: false,
        followers: 24900,
        reputation: 88,
        relationshipScore: 0,
        specialDynamic: 'Best Friends',
        dmFrequency: 'high',
      },
      {
        id: 'tw-alice',
        name: 'Alice Cullen',
        handle: '@alice.visions',
        role: 'Cullen Seer & Wardrobe Strategist',
        bio: 'already planned your outfit for next Thursday.',
        avatar: makePortraitSvg('AC', '#312E81', '#1E1B4B', '#C4B5FD'),
        personality: 'Upbeat, uncanny, affectionate, drops playful hints about things that haven\'t happened yet.',
        isNewsAccount: false,
        followers: 51200,
        reputation: 82,
        relationshipScore: 0,
        specialDynamic: 'Friends',
        dmFrequency: 'medium',
      },
      {
        id: 'tw-rosalie',
        name: 'Rosalie Hale',
        handle: '@rosalie.hale',
        role: 'Cullen Perfectionist',
        bio: 'engine oil and zero patience for reckless humans.',
        avatar: makePortraitSvg('RH', '#4A044E', '#18181B', '#F9A8D4'),
        personality: 'Sharp, skeptical, fiercely protective of her family\'s secrecy, hard-earned respect.',
        isNewsAccount: false,
        followers: 62000,
        reputation: 64,
        relationshipScore: 0,
        specialDynamic: 'Rivals',
        dmFrequency: 'low',
      },
      {
        id: 'tw-jasper',
        name: 'Jasper Hale',
        handle: '@jasper.whitlock',
        role: 'Coven Empath & Tactician',
        bio: 'reading the room before anyone speaks.',
        avatar: makePortraitSvg('JH', '#3F3F46', '#09090B', '#FDE047'),
        personality: 'Stoic, watchful, Southern-mannered strategist who feels emotional currents instantly.',
        isNewsAccount: false,
        followers: 28100,
        reputation: 79,
        relationshipScore: 0,
        specialDynamic: 'Acquaintance',
        dmFrequency: 'low',
      },
      {
        id: 'tw-emmett',
        name: 'Emmett Cullen',
        handle: '@emmett.lifts',
        role: 'Coven Heavyweight & Comic Relief',
        bio: 'still unbeaten at arm wrestling and Mario Kart.',
        avatar: makePortraitSvg('EM', '#065F46', '#09090B', '#6EE7B7'),
        personality: 'Loud, teasing, relentlessly cheerful brother energy who trolls Edward in replies.',
        isNewsAccount: false,
        followers: 44700,
        reputation: 85,
        relationshipScore: 0,
        specialDynamic: 'Friends',
        dmFrequency: 'medium',
      },
      {
        id: 'tw-news',
        name: 'Forks Whisper',
        handle: '@forkswhisper',
        role: 'Anonymous Town & High School Rumor Wire',
        bio: 'Anonymous Forks High & La Push sightings.',
        avatar: makePortraitSvg('FW', '#134E4A', '#09090B', '#5EEAD4'),
        personality: 'Nosy small-town anonymous wire obsessed with the Cullen table and coastal sightings.',
        isNewsAccount: true,
        followers: 19400,
        reputation: 49,
        relationshipScore: 0,
        specialDynamic: 'Acquaintance',
        dmFrequency: 'low',
      },
    ],
    initialPosts: [
      {
        id: 'tw-post-1',
        authorId: 'tw-news',
        isLeak: true,
        leakHeadline: 'Forks High Parking Lot Near-Miss Sparks Questions',
        content:
          'Somebody explain how a silver Volvo crossed four lanes of icy asphalt in half a second before Biology 2nd period and left zero dent?? New York transfers really bring wild luck.',
        timestamp: '35m ago',
        dayNumber: 1,
        likes: 642,
        isLikedByPlayer: false,
        comments: [
          {
            id: 'twc-1',
            authorId: 'tw-jacob',
            text: 'maybe check the actual brakes instead of making up ghost stories lol',
            timestamp: '28m ago',
            likes: 74,
          },
          {
            id: 'twc-2',
            authorId: 'tw-emmett',
            text: 'bro really just built different what can i say',
            timestamp: '22m ago',
            likes: 158,
          },
          {
            id: 'twc-3',
            authorId: 'tw-alice',
            text: 'adrenaline does crazy things in the rain ☔',
            timestamp: '19m ago',
            likes: 109,
          },
        ],
      },
    ],
    initialStories: [
      {
        id: 'tw-story-1',
        authorId: 'tw-alice',
        image: 'https://i.pinimg.com/736x/42/15/ed/4215ed15df24fb1b360323a7c7a52377.jpg',
        caption: 'Come over before it pours again.',
        timestamp: '40m ago',
        viewedByPlayer: false,
      },
    ],
    acts: makeGenericActs(
      'Twilight Universe',
      'Rain falls over Forks High as rumors circulate about the Olympic Coven and the La Push treaty line.',
    ),
  },
  {
    id: 'neon-idol',
    name: 'Neon Idol Academy',
    tagline: 'Seoul debut survival show, fancam virality & fandom wars',
    setting: 'Gangnam Studio · Dome Arena · Broadcast Stage',
    aestheticAccent: '#9D174D',
    themeDescription:
      'Korean-American trainee flown in from New York fighting for the final 5-member debut lineup while fancams and anonymous trainee leaks rock the charts.',
    defaultPlayerName: 'Sora Han',
    defaultPlayerHandle: '@sora.trainee',
    defaultPlayerRole: 'NYC Trainee · Rank #4 Vocal Ace',
    defaultPlayerBio:
      'from Queens to Gangnam 4am mirror rooms. debut showcase in 30 days. don\'t fall for broadcast edits.',
    storyPresets: [
      {
        label: 'Practice Room 4AM',
        image: 'https://i.pinimg.com/736x/55/1f/9e/551f9e7f7018b9b4bc306e30a4d3520d.jpg',
        caption: 'One more full run before vocal check.',
      },
    ],
    characters: [
      {
        id: 'ni-kael',
        name: 'Kaelen Park',
        handle: '@kael.center',
        role: 'Rank #1 Visual & Main Dancer',
        bio: 'stage first, sleep next quarter.',
        avatar: makePortraitSvg('KP', '#3B0764', '#09090B', '#F472B6'),
        personality: 'Composed perfectionist, magnetic stage presence, secretly respects your work ethic.',
        isNewsAccount: false,
        followers: 312000,
        reputation: 88,
        relationshipScore: 0,
        specialDynamic: 'Rivals',
        dmFrequency: 'high',
      },
      {
        id: 'ni-yuna',
        name: 'Yuna Seo',
        handle: '@yuna.producer',
        role: 'Songwriter Trainee & Bestie',
        bio: 'living off iced americanos and 808 demos.',
        avatar: makePortraitSvg('YS', '#1E3A8A', '#09090B', '#60A5FA'),
        personality: 'Warm, fiercely talented producer who splits midnight ramen with you and leaks sneaky demo snippets.',
        isNewsAccount: false,
        followers: 148000,
        reputation: 91,
        relationshipScore: 0,
        specialDynamic: 'Best Friends',
        dmFrequency: 'high',
      },
      {
        id: 'ni-minho',
        name: 'Minho Kang',
        handle: '@minho.rap',
        role: 'Rank #3 Main Rapper',
        bio: 'writing bars on the roof between camera blocks.',
        avatar: makePortraitSvg('MK', '#18181B', '#312E81', '#A78BFA'),
        personality: 'Blunt, fiercely loyal, funny stan-twitter energy who calls out rigged voting threads.',
        isNewsAccount: false,
        followers: 194000,
        reputation: 79,
        relationshipScore: 0,
        specialDynamic: 'Friends',
        dmFrequency: 'medium',
      },
      {
        id: 'ni-news',
        name: 'Dispatch K-Pulse',
        handle: '@dispatch.kpulse',
        role: 'Anonymous Idol & Trainee Leak Wire',
        bio: 'Anonymous agency tips · Broadcast edit leaks · Ranking shocks.',
        avatar: makePortraitSvg('DK', '#831843', '#09090B', '#F43F5E'),
        personality: 'Ruthless idol gossip feed exposing agency favoritism, practice room clashes, and secret collabs.',
        isNewsAccount: true,
        followers: 640000,
        reputation: 45,
        relationshipScore: 0,
        specialDynamic: 'Frenemies',
        dmFrequency: 'low',
      },
    ],
    initialPosts: [
      {
        id: 'ni-post-1',
        authorId: 'ni-news',
        isLeak: true,
        leakHeadline: 'LEAK: Unedited Live Vocal Mic Feed From Evaluation #2',
        content:
          'Agency staff say tonight\'s unedited mic feed proved the New York trainee at Rank #4 carried the entire bridge live while two top-seeded favorites relied on heavy backtrack.',
        timestamp: '15m ago',
        dayNumber: 1,
        likes: 4120,
        isLikedByPlayer: false,
        comments: [
          {
            id: 'nic-1',
            authorId: 'ni-yuna',
            text: 'we literally rehearsed that harmony 40 times, put some respect on the vocal booth',
            timestamp: '11m ago',
            likes: 615,
          },
          {
            id: 'nic-2',
            authorId: 'ni-kael',
            text: 'backtrack wasn\'t my call, see you on Saturday\'s main stage.',
            timestamp: '7m ago',
            likes: 882,
          },
          {
            id: 'nic-3',
            authorId: 'ni-minho',
            text: 'producers panicking right now because people heard the raw audio lol',
            timestamp: '4m ago',
            likes: 740,
          },
        ],
      },
    ],
    initialStories: [
      {
        id: 'ni-story-1',
        authorId: 'ni-yuna',
        image: 'https://i.pinimg.com/736x/e9/8f/88/e98f887815876243432174d9f7bfe418.jpg',
        caption: 'Wait till they hear the bridge tomorrow.',
        timestamp: '20m ago',
        viewedByPlayer: false,
      },
    ],
    acts: makeGenericActs(
      'Neon Idol Academy',
      'Evaluations begin and your unedited live vocal clip just went viral across Seoul.',
    ),
  },
  {
    id: 'esports-hype',
    name: 'Esports & Stream Hype',
    tagline: 'LAN Major championships, scrim leaks & creator beef',
    setting: 'New York · Berlin Arena · Team Bootcamps',
    aestheticAccent: '#3B82F6',
    themeDescription:
      'New York Tier-1 flex prodigy navigating LAN Major pressure, late-night creator streams, roster swaps, and leaked scrim VODs.',
    defaultPlayerName: 'Alex Mercer',
    defaultPlayerHandle: '@mercer.gg',
    defaultPlayerRole: 'NYC Tier-1 Prodigy & Variety Streamer',
    defaultPlayerBio:
      'New York ping diff, 14-hour ranked queue, dropping 35 on main stage anyway.',
    storyPresets: [
      {
        label: 'Berlin LAN Stage',
        image: 'https://i.pinimg.com/736x/f2/ef/2b/f2ef2b8150164dd4ba71a367d41411fe.jpg',
        caption: 'Crowd mics are going to be deafening tonight.',
      },
    ],
    characters: [
      {
        id: 'es-vex',
        name: 'Liam "VEX" Carter',
        handle: '@vex.aim',
        role: 'Defending World MVP & Rival IGL',
        bio: '3x major champ. stop leaking scrim comps.',
        avatar: makePortraitSvg('VX', '#1E3A8A', '#09090B', '#38BDF8'),
        personality: 'Cocky, ultra-competitive FPS legend who trash-talks in replies but respects raw mechanical clutch plays.',
        isNewsAccount: false,
        followers: 520000,
        reputation: 79,
        relationshipScore: 0,
        specialDynamic: 'Rivals',
        dmFrequency: 'high',
      },
      {
        id: 'es-rina',
        name: 'Rina Sato',
        handle: '@rina.plays',
        role: 'Top Variety Streamer & Duo Partner',
        bio: 'co-streaming every bracket while eating spicy ramen.',
        avatar: makePortraitSvg('RS', '#312E81', '#09090B', '#A78BFA'),
        personality: 'High-energy, hilarious, fiercely loyal duo who rallies chat and clips every iconic play.',
        isNewsAccount: false,
        followers: 610000,
        reputation: 93,
        relationshipScore: 0,
        specialDynamic: 'Best Friends',
        dmFrequency: 'high',
      },
      {
        id: 'es-kuro',
        name: 'Kuro "Byte" Lin',
        handle: '@kuro.coach',
        role: 'Head Analyst & Scrim Architect',
        bio: 'watch the minimap before tweeting roster takes.',
        avatar: makePortraitSvg('KL', '#0F172A', '#115E59', '#5EEAD4'),
        personality: 'Deadpan analytical mastermind who roasts bad macro takes in the comments.',
        isNewsAccount: false,
        followers: 142000,
        reputation: 86,
        relationshipScore: 0,
        specialDynamic: 'Mentor',
        dmFrequency: 'medium',
      },
      {
        id: 'es-news',
        name: 'Dexerto Wire',
        handle: '@dexertowire',
        role: 'Anonymous Roster & Scrim Leak Wire',
        bio: 'Anonymous org leaks · Scrim screenshots · Creator drama.',
        avatar: makePortraitSvg('DW', '#0F172A', '#1E293B', '#60A5FA'),
        personality: 'Instant breaking esports news feed amplifying scrim leaks and creator feuds.',
        isNewsAccount: true,
        followers: 890000,
        reputation: 54,
        relationshipScore: 0,
        specialDynamic: 'Acquaintance',
        dmFrequency: 'low',
      },
    ],
    initialPosts: [
      {
        id: 'es-post-1',
        authorId: 'es-news',
        isLeak: true,
        leakHeadline: 'REPORT: Bootcamps Caught Scrimming Secret Roster Ahead of Berlin',
        content:
          'Sources close to the Berlin Major confirm New York rookie @mercer.gg dropped a 2.1 rating against the defending champions in closed scrims yesterday before the lobby abruptly disconnected.',
        timestamp: '29m ago',
        dayNumber: 1,
        likes: 2890,
        isLikedByPlayer: false,
        comments: [
          {
            id: 'esc-1',
            authorId: 'es-vex',
            text: 'our coach literally had a power outage on map 2, relax with the fanfic',
            timestamp: '22m ago',
            likes: 510,
          },
          {
            id: 'esc-2',
            authorId: 'es-rina',
            text: 'sure bro, convenient timing on eco rounds 💀',
            timestamp: '15m ago',
            replyToCommentId: 'esc-1',
            replyToHandle: '@vex.aim',
            likes: 940,
          },
          {
            id: 'esc-3',
            authorId: 'es-kuro',
            text: '13-2 scoreline before the "power outage" btw',
            timestamp: '9m ago',
            replyToCommentId: 'esc-1',
            replyToHandle: '@vex.aim',
            likes: 1120,
          },
        ],
      },
    ],
    initialStories: [
      {
        id: 'es-story-1',
        authorId: 'es-rina',
        image: 'https://i.pinimg.com/736x/54/68/a3/5468a33bc43e258995f15ad01e5ad7cc.jpg',
        caption: 'Chat is already spamming predictions.',
        timestamp: '30m ago',
        viewedByPlayer: false,
      },
    ],
    acts: makeGenericActs(
      'Esports & Stream Hype',
      'Scrim leaks put your roster on the front page ahead of the Berlin Major.',
    ),
  },
];

export const PREBUILT_UNIVERSES: UniverseConfig[] = RAW_PREBUILT_UNIVERSES.map((u) => ({
  ...u,
  characters: u.characters.map((c) => hydrateCharacterPsychology(c)),
}));

export function createInitialGameState(params: {
  universe: UniverseConfig;
  gameMode: GameMode;
  playerName?: string;
  playerHandle?: string;
  playerBio?: string;
  playerAvatar?: string;
  existingCustomUniverses?: UniverseConfig[];
}): GameState {
  const { universe, gameMode, existingCustomUniverses = [] } = params;
  const now = new Date().toISOString();

  const mergedUniverses = [
    ...PREBUILT_UNIVERSES,
    ...existingCustomUniverses.filter((cu) => !PREBUILT_UNIVERSES.some((pu) => pu.id === cu.id)),
  ];
  if (!mergedUniverses.some((u) => u.id === universe.id)) {
    mergedUniverses.push(universe);
  }

  const player = {
    id: 'player',
    name: params.playerName?.trim() || universe.defaultPlayerName,
    handle: params.playerHandle?.trim() || universe.defaultPlayerHandle,
    role: universe.defaultPlayerRole,
    bio: params.playerBio?.trim() || universe.defaultPlayerBio,
    avatar:
      params.playerAvatar ||
      makePortraitSvg(
        (params.playerName?.trim() || universe.defaultPlayerName)
          .split(/\s+/)
          .map((p) => p[0])
          .join('')
          .slice(0, 2),
        '#1E1B4B',
        '#09090B',
        '#F59E0B',
      ),
    personality: 'Sharp, magnetic New Yorker shaping the social pulse.',
    isNewsAccount: false,
    isPlayer: true,
    followers: 1240,
    reputation: 64,
    relationshipScore: 100,
    specialDynamic: 'Self',
    dmFrequency: 'medium' as const,
    galleryPhotos: [
      'https://i.pinimg.com/736x/48/a6/9e/48a69e3a2bb373e86aa21370fa83ed84.jpg',
      'https://i.pinimg.com/736x/77/03/6c/77036c43c54f0fe9d6e5f39390775ee6.jpg',
      'https://i.pinimg.com/originals/c2/f7/c6/c2f7c6a82f34bb3f3c9c96682e992687.jpg',
      'https://i.pinimg.com/736x/7c/34/49/7c34491a3250a393813b5d42c6583ad8.jpg',
      'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
    ],
  };

  const characters = ensureGossipGirlInCharacters(universe.characters).map((c) =>
    hydrateCharacterPsychology({
      ...c,
      relationshipScore: 0,
      galleryPhotos:
        c.galleryPhotos && c.galleryPhotos.length > 0
          ? c.galleryPhotos
          : [
              'https://i.pinimg.com/736x/48/a6/9e/48a69e3a2bb373e86aa21370fa83ed84.jpg',
              'https://i.pinimg.com/736x/77/03/6c/77036c43c54f0fe9d6e5f39390775ee6.jpg',
              'https://i.pinimg.com/originals/c2/f7/c6/c2f7c6a82f34bb3f3c9c96682e992687.jpg',
              'https://i.pinimg.com/736x/7c/34/49/7c34491a3250a393813b5d42c6583ad8.jpg',
              'https://i.pinimg.com/736x/f5/37/64/f537641d4ef73df08eefb55aaad6fede.jpg',
            ],
    }),
  );
  const posts = universe.initialPosts.map((p) => ({
    ...p,
    comments: p.comments.map((c) => ({ ...c })),
  }));
  const stories = universe.initialStories.map((s) => ({ ...s }));
  const acts = universe.acts.map((a) => ({
    ...a,
    quests: a.quests.map((q) => ({ ...q })),
  }));

  // DMs start completely empty—contacts must be added during gameplay!
  const dmThreads = [] as GameState['dmThreads'];

  const firstWire = characters.find((c) => c.isNewsAccount);
  const notifications = [
    {
      id: 'notif-welcome-1',
      category: 'leak' as const,
      title: firstWire ? `${firstWire.name} mentioned your arrival` : 'Welcome to STATUS: PULSE',
      body: `Fresh from New York—the student campus feed (${characters.length} accounts) is already buzzing. Add contacts in DMs, reply to school papers, or post an update.`,
      timestamp: 'Just now',
      dayNumber: 1,
      read: false,
      relatedCharacterId: firstWire?.id,
      relatedPostId: posts[0]?.id,
    },
  ];

  return {
    version: 4,
    activeUniverseId: universe.id,
    gameMode,
    dayNumber: 1,
    player,
    universes: mergedUniverses,
    characters,
    posts,
    stories,
    dmThreads,
    activityHistory: [],
    notifications,
    currentActNumber: 1,
    acts,
    storyCompleted: false,
    completedActivitiesCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}
