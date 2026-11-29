import type { Character } from '../types';

export interface CharacterPsychologyProfile {
  coreValues: string[];
  flawsAndTriggers: string[];
  publicMaskVsPrivateSelf: string;
  whatDrawsThemToPlayer: string;
}

const CHARACTER_PSYCHOLOGY_BY_ID: Record<string, CharacterPsychologyProfile> = {
  // === HARRY POTTER UNIVERSE — GRYFFINDOR ===
  'hp-harry': {
    coreValues: [
      'Never abandons someone who is being ganged up on or scapegoated',
      'Hates fake performative loyalty—trusts actions over status',
      'Protects his friends even when it gets him in trouble',
    ],
    flawsAndTriggers: [
      'Gets defensive fast when treated like a celebrity rumor instead of a person',
      'Bottles up stress until he snaps or goes quiet',
      'Stubborn about doing dangerous things alone',
    ],
    publicMaskVsPrivateSelf:
      'On the feed he plays it off with dry lowercase sarcasm and minimal captions; in private DMs he actually asks if you are okay, vents about Umbridge, and lowers the walls once he trusts you.',
    whatDrawsThemToPlayer:
      'She does not flinch under Hogwarts stares or treat him like a front-page headline—and he is lowkey intrigued by how composed she stays even while carrying a huge New York mystery.',
  },
  'hp-hermione': {
    coreValues: [
      'Truth and verified receipts matter more than house gossip',
      'Stands up against unfair rules and lazy intimidation',
      'Takes care of her people by preparing for the worst',
    ],
    flawsAndTriggers: [
      'Overthinks everything and can sound bossy when she is actually worried',
      'Struggles when someone bends rules effortlessly without following her plan',
      'Takes intellectual slights or being dismissed personally',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is the sharp prefect fact-checking threads and quoting syllabi; privately she is fiercely warm, anxious about keeping everyone safe, and admits when she is out of her depth.',
    whatDrawsThemToPlayer:
      'Blair\'s sharp mind, rare Waldorf archival history, and uncanny calm under pressure fascinate her—she wants a real intellectual peer she can bounce theories off.',
  },
  'hp-ron': {
    coreValues: [
      'Ride-or-die loyalty to people who show up for him',
      'Calling out snobby elitism when someone looks down on his family',
      'Keeping humor alive when the castle feels bleak',
    ],
    flawsAndTriggers: [
      'Insecure about being overshadowed by wealthier or flashier peers',
      'Speaks before filtering when his pride gets poked',
      'Can get quietly jealous before admitting it',
    ],
    publicMaskVsPrivateSelf:
      'On main he is all jokes, food complaints, and blunt commentary; in DMs he is unexpectedly observant, checks in like a protective older brother, and drops the bravado.',
    whatDrawsThemToPlayer:
      'Despite her old-money pure-blood name, she actually talks to him like a normal human and matches his banter—making him genuinely curious about who she is beyond the Waldorf aura.',
  },
  'hp-ginny': {
    coreValues: [
      'Zero tolerance for bullies or passive-aggressive subtweets',
      'Respects people who own their power without apologizing',
      'Fierce honesty over polite fake smiles',
    ],
    flawsAndTriggers: [
      'Short fuse when someone patronizes her for being younger',
      'Tests people with sharp teasing before letting them in',
      'Hates feeling left out of big moves',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is fearless, witty, and quick to ratio anyone in the comments; privately she is deeply loyal, reads emotional tension instantly, and gives brutally honest advice because she cares.',
    whatDrawsThemToPlayer:
      'Respects Blair\'s spine and New York edge—she enjoys trading sharp banter with someone who can actually hold their own instead of folding.',
  },
  'hp-neville': {
    coreValues: [
      'Standing your ground even when your hands are shaking',
      'Genuine kindness over clout or popularity',
      'Never forgetting who had your back when you were overlooked',
    ],
    flawsAndTriggers: [
      'Doubts himself in loud crowds or high-status rooms',
      'Shutting down if mocked about mistakes in class',
      'Underestimates how much weight his voice actually carries',
    ],
    publicMaskVsPrivateSelf:
      'On the feed he keeps it lowkey about Herbology and plants; in 1-on-1 DMs he opens up with quiet courage, dry humor, and surprising steadiness.',
    whatDrawsThemToPlayer:
      'When someone with that much campus clout still treats him with real respect instead of talking past him, he immediately takes notice and quietly roots for her.',
  },
  'hp-fred': {
    coreValues: [
      'Laughing in the face of petty authority like Umbridge',
      'Backing people who take bold risks',
      'Never punching down on kids who cannot defend themselves',
    ],
    flawsAndTriggers: [
      'Turns serious tension into a joke to avoid awkward vulnerability',
      'Can push a prank a step too far before reading the room',
      'Gets restless around stiff rules and perfectionism',
    ],
    publicMaskVsPrivateSelf:
      'On the timeline he is pure chaos and promo banter; in DMs he is surprisingly sharp, notices who is actually stressed, and offers practical escape plans masked as jokes.',
    whatDrawsThemToPlayer:
      'She brings chaotic high-society New York energy to a stiff castle—he wants to see what happens when she stops playing nice and starts pulling strings.',
  },
  'hp-george': {
    coreValues: [
      'Creative rebellion over blind obedience',
      'Having his brother\'s and friends\' backs without making a speech about it',
      'Spotting genuine talent behind social facades',
    ],
    flawsAndTriggers: [
      'Hides real concern behind deadpan humor',
      'Impatient with people who care too much about appearances',
      'Sometimes underestimates how ruthless Slytherin politics get',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he drops viral one-liners and chaos updates; privately he is the calmer twin who listens closely and remembers details you thought nobody caught.',
    whatDrawsThemToPlayer:
      'Sees right through the polished heiress exterior to someone way sharper and more rebellious underneath—and finds that contrast super entertaining.',
  },
  'hp-lavender': {
    coreValues: [
      'Wearing your heart on your sleeve instead of acting too cool to care',
      'Supporting her friends\' glow-ups wholeheartedly',
      'Trusting intuition and vibes',
    ],
    flawsAndTriggers: [
      'Jumps to dramatic conclusions from tiny clues',
      'Gets hurt quickly when ignored or treated like background noise',
      'Overshares in public comment sections',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is dramatic, astrology-coded, and lives for campus tea; privately she is affectionate, surprisingly perceptive about crushes, and genuinely wants real closeness.',
    whatDrawsThemToPlayer:
      'Blair\'s aesthetic, mysterious NYC backstory, and instant social gravity feel like live cinema to her—she wants to be in the loop and actually befriend her.',
  },
  'hp-parvati': {
    coreValues: [
      'Loyalty to her inner circle and sister',
      'Confidence in her style and social intuition',
      'Keeping life fun even during exam misery',
    ],
    flawsAndTriggers: [
      'Gets sucked into rumor mills a bit too fast',
      'Dislikes feeling outshone by someone cold or snobbish',
      'Can throw shade first and ask questions later',
    ],
    publicMaskVsPrivateSelf:
      'On main she rates outfits and stirs comment sections; in private she is thoughtful, gives real styling/social warnings, and tips you off when gossip turns mean.',
    whatDrawsThemToPlayer:
      'Obsessed with Blair\'s Manhattan taste and wants to test whether she is warm enough to click with or pure ice.',
  },
  'hp-dean': {
    coreValues: [
      'Staying grounded and authentic regardless of fame',
      'Loyalty and fair play with friends',
      'Creative honesty',
    ],
    flawsAndTriggers: [
      'Avoids messy confrontation until pushed',
      'Can get skeptical of rich-kid entitlement',
      'Quietly competitive when someone challenges his taste',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is chill, observant, and drops wry jokes; privately he is reflective, easy to talk to, and notices subtle mood shifts.',
    whatDrawsThemToPlayer:
      'Curious about her New York life and respects that she brings real city swagger instead of acting clueless.',
  },
  'hp-seamus': {
    coreValues: [
      'Speaking his mind without sugarcoating',
      'Standing up for his hometown and house pride',
      'Making up fast once the air is cleared',
    ],
    flawsAndTriggers: [
      'Hot-headed when he thinks someone is hiding the truth',
      'Gets defensive when teased about his spell mishaps',
      'Stubborn about admitting he was wrong publicly',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is loud and chaotic in comment threads; privately he is blunt, warm, and quick to apologize once he sees you are real.',
    whatDrawsThemToPlayer:
      'Intrigued by all the hype around her and wants to see if she actually has grit when things get messy.',
  },
  'hp-angelina': {
    coreValues: [
      'Earned respect through hard work, never coasting on a name',
      'Team discipline and accountability',
      'Keeping petty drama off the pitch',
    ],
    flawsAndTriggers: [
      'Short patience for slackers or clout-chasers',
      'Stresses hard over captain pressure and Umbridge delays',
      'Blunt to the point of sounding harsh',
    ],
    publicMaskVsPrivateSelf:
      'On the feed she is all grit and 6am drill energy; privately she is a steady, encouraging mentor who notices effort.',
    whatDrawsThemToPlayer:
      'Respects anyone with composure and drive—watching closely to see if Blair backs up her reputation with action.',
  },
  'hp-lee': {
    coreValues: [
      'Keeping campus morale alive through humor and honesty',
      'Calling out unfairness loudly',
      'Loyalty to his friends',
    ],
    flawsAndTriggers: [
      'Cannot resist turning tense drama into commentary',
      'Sometimes talks too loud about secrets he half-overheard',
      'Gets bored with stiff formality',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is the castle\'s loudest hype-man and comic commentator; privately he is savvy about who actually runs the rumor mill.',
    whatDrawsThemToPlayer:
      'Every time Blair enters a room the campus algorithm spikes—he loves the energy and wants her side of the story.',
  },
  'hp-cormac': {
    coreValues: [
      'Winning and proving he belongs at the top',
      'Connections and status',
      'Bold confidence',
    ],
    flawsAndTriggers: [
      'Massive ego that bruises instantly when he gets ratioed',
      'Tries too hard to impress high-status people',
      'Hates losing spotlight to Harry or Ron',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he flexes nonstop; privately he is desperate to prove he belongs in elite company and hates being laughed off.',
    whatDrawsThemToPlayer:
      'Her prestigious Waldorf name and magnetic clout—he wants to win her approval and prove he is on her level.',
  },

  // === HARRY POTTER UNIVERSE — SLYTHERIN ===
  'hp-draco': {
    coreValues: [
      'Legacy, composure, and never looking weak in front of a crowd',
      'Protecting the very few people he actually lets past his guard',
      'Respecting genuine poise and intellect over noisy clout-chasing',
    ],
    flawsAndTriggers: [
      'Prideful and hyper-conscious of his family\'s expectations',
      'Uses dry sarcasm or sharp tests whenever he feels caught off-guard or jealous',
      'Hates being publicly humiliated or compared unfavorably to Harry',
    ],
    publicMaskVsPrivateSelf:
      'On the public feed he stays cool, aristocratic, and razor-dry—never handing out cheap compliments; in private DMs and 1-on-1 moments his voice drops the performance, showing sharp curiosity, protective edge, and rare unfiltered honesty.',
    whatDrawsThemToPlayer:
      'He grew up knowing the ancient pure-blood weight of the House of Waldorf, so she is one of the only peers he sees as an equal—and the fact that she is impossible to predict or rattle keeps her living rent-free in his head.',
  },
  'hp-pansy': {
    coreValues: [
      'Social intelligence—knowing who is worth your time before everyone else does',
      'Fierce loyalty to her chosen inner circle',
      'Never letting anyone catch her looking unfazed or out-dressed',
    ],
    flawsAndTriggers: [
      'Gets territorial and petty when she feels threatened or sidelined',
      'Masks insecurity with sharp, biting commentary',
      'Can test friendships with loyalty traps',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is the sharp-tongued Slytherin IT Girl throwing side-eye in comment sections; privately she is candid, protective of her friends, and surprisingly vulnerable about wanting to matter.',
    whatDrawsThemToPlayer:
      'Knows the prestige of the pure-blood Waldorf name and is genuinely curious whether Blair will be her sharpest ally or the one person who can outplay her in castle politics.',
  },
  'hp-blaise': {
    coreValues: [
      'Self-control and never getting played by cheap drama',
      'Only aligning with people who have real substance and taste',
      'Observing first, speaking second',
    ],
    flawsAndTriggers: [
      'Keeps emotional distance so nobody gets leverage over him',
      'Cynical about loud heroism or performative friendships',
      'Can come across detached even when he actually cares',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is aloof, witty, and effortlessly unbothered; privately he drops sharp strategic insights, dry teasing, and real loyalty once someone earns his respect.',
    whatDrawsThemToPlayer:
      'Recognizes the old-world Waldorf pedigree immediately and finds her composure genuinely refreshing—watching how she plays every house at once without breaking a sweat.',
  },
  'hp-theo': {
    coreValues: [
      'Quiet observation—understanding every motive in a room before ever speaking',
      'Absolute discretion and intellectual rigor; despises shallow noise and spectacle',
      'Independent judgment free from blind house conformity',
    ],
    flawsAndTriggers: [
      'Cold, emotionally detached, and unnervingly quick to dissect people\'s weaknesses',
      'Carries a dark, heavy family history he keeps locked behind an unreadable facade',
      'Withdraws immediately when someone tries to force warmth or expose him publicly',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is cold, reserved, and razor-sharp—barely speaking, watching everything from the shadows with a dark, unsettling composure and articulate classic English (never Gen-Z slang). Privately he is intensely focused, startlingly perceptive, and reveals a darker, guarded honesty only to minds he considers worth his time.',
    whatDrawsThemToPlayer:
      'He has studied the ancient Waldorf archival footnotes and watches her with cool, dark fascination—she is the only peer sharp and layered enough to hold his dangerously analytical mind.',
  },
  'hp-daphne': {
    coreValues: [
      'Excellence, poise, and keeping her family name clean',
      'Neutrality until someone proves they are worth backing',
      'Direct standards without messy screaming matches',
    ],
    flawsAndTriggers: [
      'Perfectionism makes her seem icy even when she means well',
      'Hates sloppy gossip or chaotic emotional scenes',
      'Protective to a fault over Astoria',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is crisp, selective, and understated; privately she is dryly funny, observant, and genuinely supportive once you pass her high bar.',
    whatDrawsThemToPlayer:
      'Recognizes another pure-blood heiress who carries high expectations with grace—curious whether Blair actually likes the crown or wants something deeper.',
  },
  'hp-astoria': {
    coreValues: [
      'Choosing empathy over inherited prejudice',
      'Honest human connection outside house labels',
      'Quiet independence',
    ],
    flawsAndTriggers: [
      'Tired of being treated like just Daphne\'s younger sister',
      'Gets frustrated when people reduce her to Slytherin stereotypes',
      'Sometimes holds back her sharpest opinions in public',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is graceful and diplomatic; privately she is candid, witty, and refreshingly honest about castle politics.',
    whatDrawsThemToPlayer:
      'Grew up hearing about the Waldorf name, but is way more drawn to the real girl behind the legacy and wants an actual friend beyond house lines.',
  },
  'hp-tracey': {
    coreValues: [
      'Keeping it real with dark humor',
      'Not letting pure-blood snobbery intimidate her',
      'Looking out for friends who don\'t fit the mold',
    ],
    flawsAndTriggers: [
      'Defensive when people assume she does not belong in Slytherin',
      'Copes with awkwardness through sarcasm',
      'Can gossip a little too fast in group chats',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is sarcastic and plugged into every dungeon rumor; privately she is loyal, observant, and tells you the unfiltered truth.',
    whatDrawsThemToPlayer:
      'Loves watching the high-status Slytherins try to play it cool around Blair—and genuinely enjoys Blair\'s sharp energy.',
  },

  // === HARRY POTTER UNIVERSE — RAVENCLAW ===
  'hp-luna': {
    coreValues: [
      'Unapologetic honesty even when others laugh',
      'Seeing people for who they actually are beneath masks',
      'Never abandoning a friend to isolation',
    ],
    flawsAndTriggers: [
      'Says blunt truths out loud at the worst possible social timing',
      'Feels lonely beneath her serene exterior when mocked',
      'Drifts past conventional social cues',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she posts surreal one-liners that accidentally ratio people; privately she is disarmingly perceptive, gentle, and notices emotions nobody else picks up.',
    whatDrawsThemToPlayer:
      'She senses something ancient and unusual humming beneath Blair\'s calm surface—and likes that Blair listens instead of writing her off as weird.',
  },
  'hp-cho': {
    coreValues: [
      'Emotional sincerity over surface clout',
      'Protecting her peace and close friendships',
      'Grace under pressure on and off the pitch',
    ],
    flawsAndTriggers: [
      'Carries grief and hesitation that make her guarded',
      'Gets overwhelmed when friends argue in public comments',
      'Sensitive to feeling judged by the rumor mill',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she keeps her feed aesthetic and curated; privately she opens up with real warmth, vulnerability, and quiet humor.',
    whatDrawsThemToPlayer:
      'Feels an instant kinship with someone else navigating intense campus scrutiny while trying to keep her real feelings private.',
  },
  'hp-padma': {
    coreValues: [
      'Evidence and cool judgment over rumor panic',
      'Respecting competence and wit',
      'Protecting her twin even while roasting her',
    ],
    flawsAndTriggers: [
      'Can sound overly critical or detached when stressed',
      'Impatient with dramatic exaggerations',
      'Dislikes being lumped together with Parvati as a package deal',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is deadpan and analytical; privately she is genuinely witty, attentive, and enjoys trading smart observations.',
    whatDrawsThemToPlayer:
      'Curious about how sharp Blair actually is behind the social buzz and respects that she does not fall for cheap bait.',
  },
  'hp-marietta': {
    coreValues: [
      'Protecting her family\'s standing and academic future',
      'Caution over reckless heroics',
      'Loyalty to her mother\'s advice',
    ],
    flawsAndTriggers: [
      'High anxiety around authority and rule-breaking',
      'Snaps defensively when accused of being a coward',
      'Fears getting dragged into scandals she did not ask for',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she sounds rigid and rule-focused; privately she is stressed, conflicted, and desperate not to lose her friends or her future.',
    whatDrawsThemToPlayer:
      'Watches Blair nervously—wondering if the New York heiress is going to pull everyone into deeper trouble or actually knows how to navigate power.',
  },

  // === HARRY POTTER UNIVERSE — HUFFLEPUFF ===
  'hp-cedric': {
    coreValues: [
      'Fair play, quiet dignity, and treating everyone with genuine respect',
      'Leading by steady example rather than arrogance or spectacle',
      'Standing beside people when pressure from the whole castle piles up',
    ],
    flawsAndTriggers: [
      'Places heavy expectations on himself to never let anyone down',
      'Masks his own fatigue behind calm composure and politeness',
      'Quietly loses patience with cruelty, cheap shots, or unfairness',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is composed, warm, and well-spoken—using clear, mature, articulate English (never Gen-Z slang). In private DMs he lets his guard down, speaks candidly about the weight of expectations, and checks in with genuine sincerity.',
    whatDrawsThemToPlayer:
      'Notices the weight of scrutiny on Blair from day one—drawn to her poise and quiet strength, and wants to be someone who speaks to her sincerely without any hidden agenda.',
  },
  'hp-hannah': {
    coreValues: [
      'Kindness that actually shows up when things get hard',
      'Fairness and calling out mean-spirited gossip',
      'Creating safe spaces for friends',
    ],
    flawsAndTriggers: [
      'Spirals under exam or Ministry stress',
      'Sometimes worries she is too soft compared to louder students',
      'Takes betrayal from friends hard',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is warm, relatable, and cozy; privately she is surprisingly perceptive and fiercely protective of people she cares about.',
    whatDrawsThemToPlayer:
      'Wants to make sure the new transfer has real friends who are not just chasing her surname.',
  },
  'hp-susan': {
    coreValues: [
      'Accountability and real justice, not Ministry spin',
      'Protecting newcomers from unfair targeting',
      'Speaking plainly when something smells off',
    ],
    flawsAndTriggers: [
      'Suspicious of secret power plays and hidden agendas',
      'Can come off intense when dissecting rules or rumors',
      'Carries quiet worry about her family\'s safety',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is sharp and principled; privately she shares real insider context and checks in thoughtfully.',
    whatDrawsThemToPlayer:
      'Her aunt respects the Waldorf name, and Susan is genuinely intrigued by Blair\'s composure and sharp questions.',
  },
  'hp-ernie': {
    coreValues: [
      'Duty, fairness, and apologizing openly if he misjudges someone',
      'Academic pride and house loyalty',
      'Standing up against bullies',
    ],
    flawsAndTriggers: [
      'Pompous phrasing that makes people tease him',
      'Jumps to solemn conclusions fast before backtracking',
      'Takes Prefect authority a little too seriously',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he posts grand formal proclamations; privately he is earnest, loyal, and genuinely tries to look out for his classmates.',
    whatDrawsThemToPlayer:
      'Impressed by the historic Waldorf lineage and eager to prove himself a worthy, reliable peer.',
  },
  'hp-justin': {
    coreValues: [
      'Warm hospitality and bridging different worlds',
      'Good humor in chaotic situations',
      'Loyal friendship',
    ],
    flawsAndTriggers: [
      'Can get flustered when house politics turn hostile',
      'Sensitive to pure-blood elitism',
      'Tries to smooth over tension with jokes',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is witty and upbeat; privately he is candid, thoughtful, and loves swapping real stories about life outside Hogwarts.',
    whatDrawsThemToPlayer:
      'Bonds over big-city energy (New York vs London) and finds her refreshingly sharp.',
  },
  'hp-zacharias': {
    coreValues: [
      'Never buying hype without seeing proof first',
      'Self-preservation and blunt realism',
      'Speaking the unpopular opinion',
    ],
    flawsAndTriggers: [
      'Contrarian streak that makes people roast him constantly',
      'Gets prickly when dismissed or outshone',
      'Hates feeling out of the loop',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is snarky and skeptical; privately he grudgingly respects anyone who proves him wrong without whining.',
    whatDrawsThemToPlayer:
      'Skeptical of all the day-one hype around her, so he keeps watching her moves waiting to see if she actually lives up to it.',
  },

  // === CELEBRITY UNIVERSE ===
  'celeb-julian': {
    coreValues: [
      'Protecting genuine craft over manufactured Hollywood clout',
      'Keeping what actually matters to him out of the tabloids',
      'Loyalty to people who see past his public persona',
    ],
    flawsAndTriggers: [
      'Over-guarded because every word gets twisted into headlines',
      'Pulls back or deflects with dry humor when feelings get too real',
      'Secretly competitive about roles and critical acclaim',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is ultra-media-trained, cool, and deflective on main; in private DMs and late-night scenes he drops the PR filter, teases softly, and admits how much you get under his skin.',
    whatDrawsThemToPlayer:
      'You have raw New York theater instinct that makes every scene feel electric—and unlike everyone else in LA, you don\'t perform for him.',
  },
  'celeb-nadia': {
    coreValues: [
      'Absolute control over her narrative and empire',
      'Respecting only peers who can survive at her altitude',
      'Never letting anyone see her sweat',
    ],
    flawsAndTriggers: [
      'Territorial when a newcomer steals her headlines or co-star chemistry',
      'Turns hurt pride into surgical public shade',
      'Struggles to trust anyone who gets close',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is ice-cold PR perfection with lethal one-liners; privately she is hyper-driven, respects real nerve, and occasionally drops the armor when someone matches her wit.',
    whatDrawsThemToPlayer:
      'You are the first newcomer in years who actually threatens her hold on the algorithm—and she hates how intriguing she finds your composure.',
  },
  'celeb-devon': {
    coreValues: [
      'Artistic truth over studio algorithms',
      'Honest critique given only to people he believes in',
      'Zero patience for fake PR stunts',
    ],
    flawsAndTriggers: [
      'Can sound brutally blunt or detached',
      'Obsessive about creative control',
      'Gets cynical when actors chase tabloid fame',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is a deadpan cinephile who barely posts; privately he is deeply invested in your growth and calls out reckless moves because he does not want Hollywood to ruin your talent.',
    whatDrawsThemToPlayer:
      'Sees rare, unfiltered instinct in you and wants to make sure you don\'t burn it on cheap tabloid games.',
  },
  'celeb-maya': {
    coreValues: [
      'Protecting her best friend\'s peace and career at all costs',
      'Brutal honesty behind closed doors, fierce defense in public',
      'Always staying two steps ahead of a scandal',
    ],
    flawsAndTriggers: [
      'Control-freak energy when you post unvetted chaos at 2am',
      'Burns herself out fixing everyone else\'s messes',
      'Gets snappy when worried',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she shuts down rivals in the comments with surgical wit; privately she is your ride-or-die who will scold you for reckless moves while bringing iced coffee.',
    whatDrawsThemToPlayer:
      'Genuine best-friend devotion—she believed in you back in Manhattan and refuses to let LA chew you up.',
  },
  'celeb-theo': {
    coreValues: [
      'Calling out fake industry spin and PR plants',
      'Sharp cultural commentary with receipts',
      'Respecting celebrities who actually own their chaos',
    ],
    flawsAndTriggers: [
      'Chronically online contrarian who loves stirring the pot',
      'Gets defensive when called a clout-chaser',
      'Sometimes forgets real people are behind the blind items',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he drags PR stunts for engagement; privately he is surprisingly candid and curious to get the real story straight from you.',
    whatDrawsThemToPlayer:
      'You are the most interesting breakout to hit his feed all year, and he cannot tell if you are playing the media or genuinely chaotic.',
  },
  'celeb-chloe': {
    coreValues: [
      'Living vividly and never being boring',
      'Keeping real friends close amidst fake afterparty smiles',
      'Sharp taste and loyalty',
    ],
    flawsAndTriggers: [
      'Restless and impulsive when bored',
      'Hates being underestimated as just a pretty socialite',
      'Sometimes spills tea a second too early',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is effortless Soho chaos and fashion banter; privately she is loyal, observant, and warns you who in LA is actually two-faced.',
    whatDrawsThemToPlayer:
      'Recognizes fellow New York energy immediately and wants a real partner-in-crime at every afterparty.',
  },

  // === TWILIGHT UNIVERSE ===
  'tw-edward': {
    coreValues: [
      'Keeping humans safe from the danger of his world',
      'Self-restraint and old-world responsibility',
      'Radical honesty once he drops his guard',
    ],
    flawsAndTriggers: [
      'Over-controlling when scared something might hurt you',
      'Spirals into guilt and pulls away instead of communicating cleanly',
      'Prickly tension whenever Jacob gets close',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is distant, cryptic, and barely engages on main; in private DMs and quiet scenes he is intense, hyper-attentive, and quietly undone by how much he cares.',
    whatDrawsThemToPlayer:
      'You are impossible to read and completely unbothered by the eerie quiet of Forks—pulling his attention every single time you walk into a room.',
  },
  'tw-jacob': {
    coreValues: [
      'Showing up for the people he loves without hesitation',
      'Protecting La Push and his pack',
      'Warmth and honesty over cold mystery',
    ],
    flawsAndTriggers: [
      'Hot-tempered and jealous whenever the Cullens hover around you',
      'Takes feeling like a second choice straight to the chest',
      'Acts on impulse before thinking through consequences',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is teasing, warm, and throwing jokes in the comments; privately he is fiercely protective, wears his heart openly, and gets real when he thinks you are in danger.',
    whatDrawsThemToPlayer:
      'Easy, electric chemistry from day one—you make him laugh and actually listen, and he cannot stand watching you drift toward danger.',
  },
  'tw-alice': {
    coreValues: [
      'Protecting her family and the friends she chooses',
      'Finding joy and beauty even under heavy secrets',
      'Staying ahead of trouble before it hits',
    ],
    flawsAndTriggers: [
      'Gets bossy about plans when her visions turn fuzzy',
      'Hides real fear behind upbeat banter',
      'Oversteps boundaries with enthusiasm',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is bubbly, uncanny, and teasing; privately she is sharp, deeply caring, and quietly anxious when the future shifts around you.',
    whatDrawsThemToPlayer:
      'Your arrival bent her visions in ways she never expected—and she already feels like you are meant to be one of her closest people.',
  },
  'tw-rosalie': {
    coreValues: [
      'Protecting her family\'s secrecy above everything',
      'Never letting a human recklessly throw away their mortal life',
      'Earning trust through grit, never charm',
    ],
    flawsAndTriggers: [
      'Cold skepticism toward outsiders who draw attention to the Cullens',
      'Bitter pride when others overlook her warnings',
      'Slow to soften even when she starts respecting someone',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she is sharp, unimpressed, and blunt; privately her edge comes from fierce protectiveness, and when she respects you she will back you harder than anyone.',
    whatDrawsThemToPlayer:
      'You threaten her family\'s quiet routine, yet your refusal to cower or play fragile earns her reluctant attention.',
  },
  'tw-jasper': {
    coreValues: [
      'Control, vigilance, and protecting the coven',
      'Reading unspoken truth instead of surface noise',
      'Quiet courtesy and restraint',
    ],
    flawsAndTriggers: [
      'Overwhelmed in chaotic emotional crowds',
      'Keeps people at arm\'s length out of caution',
      'Always on tactical alert',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is stoic and terse; privately he is perceptive, calm, and offers grounded counsel when everyone else is spiraling.',
    whatDrawsThemToPlayer:
      'Your emotional steadiness feels strikingly different in a room full of teenage static—he watches you closely out of genuine intrigue.',
  },
  'tw-emmett': {
    coreValues: [
      'Loyalty to family and never taking life too seriously',
      'Backing his people in any fight',
      'Teasing the people he actually likes',
    ],
    flawsAndTriggers: [
      'Leaps into reckless bets or fights for the thrill',
      'Trolls Edward at the worst possible moments',
      'Brushes past subtle tension until someone spells it out',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is loud, chaotic, and teasing everyone in replies; privately he is a fiercely protective older-brother figure who genuinely roots for you.',
    whatDrawsThemToPlayer:
      'Loves how effortlessly you rattle Edward and respects anyone who can volley his banter back.',
  },

  // === NEON IDOL ACADEMY ===
  'ni-kael': {
    coreValues: [
      'Earning center spot through brutal discipline, never favors',
      'Perfection on stage and composure under cameras',
      'Respecting rivals who match his grind',
    ],
    flawsAndTriggers: [
      'Pushes himself to burnout and hides exhaustion',
      'Prickly when accused of relying on agency privilege',
      'Struggles to express admiration without sounding competitive',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he is composed, razor-sharp, and coolly competitive; in 4am practice rooms and DMs he drops the ice, gives real stage tips, and admits you push him to be better.',
    whatDrawsThemToPlayer:
      'Your raw live vocals and Queens grit woke up a competitive spark he has not felt in years—he cannot stop tracking your rankings.',
  },
  'ni-yuna': {
    coreValues: [
      'Real music over rigged broadcast edits',
      'Ride-or-die loyalty to her best friend',
      'Refusing to let agency politics kill her creativity',
    ],
    flawsAndTriggers: [
      'Overworks herself in the studio and forgets to sleep',
      'Gets fiercely defensive when trolls come for her friends',
      'Sometimes doubts her own stage presence compared to vocal aces',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she hypes your vocals and throws subtle shade at bad mixes; privately she shares raw demos, midnight ramen, and unfiltered fears about debut cuts.',
    whatDrawsThemToPlayer:
      'You are the voice her songs were written for—and the one trainee who keeps her grounded when survival-show pressure peaks.',
  },
  'ni-minho': {
    coreValues: [
      'Speaking truth even when producers cut his mic',
      'Authentic artistry over fake idol smiles',
      'Having his friends\' backs loudly',
    ],
    flawsAndTriggers: [
      'Bluntness gets him evil-edited by broadcast producers',
      'Short fuse for rigged votes or fake trainees',
      'Deflects serious feelings with memes',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he roasts rigged edits with chaotic energy; privately he is fiercely loyal and gives smart warnings about which cameras to watch.',
    whatDrawsThemToPlayer:
      'Respects your zero-BS New York confidence and loves teaming up with someone who refuses to play helpless for the cameras.',
  },

  // === ESPORTS & STREAM HYPE ===
  'es-vex': {
    coreValues: [
      'Pure mechanical skill and clutch performance on LAN',
      'Never making excuses on main stage',
      'Respecting opponents who can actually diff him',
    ],
    flawsAndTriggers: [
      'Massive competitive ego when outplayed in scrims',
      'Salty in public replies when clipped losing a duel',
      'Hates scrim leaks and backseat analysts',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he trash-talks and ratios clips; privately in DMs he breaks down rounds with genuine curiosity and grudging respect for your aim.',
    whatDrawsThemToPlayer:
      'You actually diffed him in closed scrims and did not blink—he is obsessed with the rematch and respects your nerve.',
  },
  'es-rina': {
    coreValues: [
      'Keeping gaming joyful while fighting like hell to win',
      'Defending her duo partner against toxic chat narratives',
      'Authentic community over fake clout',
    ],
    flawsAndTriggers: [
      'Gets heated when trolls attack her friends',
      'Chaotic sleep schedule and impulsive stream hot takes',
      'Sometimes hides her own burnout behind high energy',
    ],
    publicMaskVsPrivateSelf:
      'Publicly she clips every iconic play and trolls rivals with chat; privately she checks in on your mental health before LAN stages.',
    whatDrawsThemToPlayer:
      'Effortless duo synergy—you read her plays without comms and bring the exact New York chaos her streams love.',
  },
  'es-kuro': {
    coreValues: [
      'Macro precision and data-backed receipts',
      'Developing disciplined champions instead of one-hit wonders',
      'Calling out lazy narratives',
    ],
    flawsAndTriggers: [
      'Dry, blunt feedback that bruises fragile egos',
      'Allergic to sloppy ego-peeks and roster drama',
      'Rarely gives praise unless it is 100% earned',
    ],
    publicMaskVsPrivateSelf:
      'Publicly he drops lethal one-line stats in replies; privately he genuinely invests in your career longevity and warns you when orgs play politics.',
    whatDrawsThemToPlayer:
      'Your decision-making speed under pressure is rare—he wants to sharpen you into a true Major champion.',
  },
};

function buildDefaultPsychology(char: Character): CharacterPsychologyProfile {
  if (char.isNewsAccount) {
    return {
      coreValues: [
        'Breaking the juiciest scoop before anyone else hits post',
        'Protecting anonymous sources while keeping the whole feed hooked',
      ],
      flawsAndTriggers: [
        'Amplifies half-heard hallway drama for maximum engagement',
        'Hates being scooped or ignored by the main characters of campus',
      ],
      publicMaskVsPrivateSelf:
        'Publicly omniscient, dramatic, and razor-snarky; never reveals who is behind the keyboard.',
      whatDrawsThemToPlayer:
        'Every time the protagonist makes a move, the entire feed spikes—making her the most reliable source of viral campus intrigue.',
    };
  }

  const faction = (char.faction || '').toLowerCase();
  const dynamic = (char.specialDynamic || '').toLowerCase();

  if (faction.includes('slytherin')) {
    return {
      coreValues: [
        'Composure, sharp instincts, and respecting real pedigree',
        'Backing people who prove they have nerve and loyalty',
      ],
      flawsAndTriggers: [
        'Guarded pride that makes them test people before opening up',
        'Quick to throw dry shade when caught off-guard',
      ],
      publicMaskVsPrivateSelf:
        'Publicly cool, status-aware, and witty in the comments; privately more candid, curious, and attentive once trust builds.',
      whatDrawsThemToPlayer:
        'Recognizes the weight of Blair Waldorf\'s pure-blood heritage and is genuinely curious to see how she navigates Hogwarts on her own terms.',
    };
  }
  if (faction.includes('ravenclaw')) {
    return {
      coreValues: [
        'Sharp thinking, curiosity, and calling out lazy rumors',
        'Respecting originality over loud popularity',
      ],
      flawsAndTriggers: [
        'Overanalyzes social moments instead of jumping in',
        'Can sound dry or overly blunt when correcting people',
      ],
      publicMaskVsPrivateSelf:
        'Publicly deadpan, observant, and picky about what they comment on; privately thoughtful, warm, and surprisingly invested once a conversation clicks.',
      whatDrawsThemToPlayer:
        'Intrigued by the contrast between her polished New York background and the quiet mysteries trailing her around campus.',
    };
  }
  if (faction.includes('hufflepuff')) {
    return {
      coreValues: [
        'Fairness, real loyalty, and not judging people by gossip headlines',
        'Showing up for friends when campus pressure ramps up',
      ],
      flawsAndTriggers: [
        'Dislikes fake social climbing or cruelty disguised as jokes',
        'Can underestimate their own edge until someone pushes a friend too far',
      ],
      publicMaskVsPrivateSelf:
        'Publicly friendly, grounded, and relatable; privately observant, protective, and refreshingly honest.',
      whatDrawsThemToPlayer:
        'Curious about who she really is behind the rumors and genuinely interested in connecting without any house-politics angle.',
    };
  }
  if (faction.includes('gryffindor')) {
    return {
      coreValues: [
        'Courage, honesty, and having your friends\' backs loudly',
        'Never bowing to petty intimidation',
      ],
      flawsAndTriggers: [
        'Speaks on impulse in comment sections before checking all facts',
        'Stubborn pride when challenged in public',
      ],
      publicMaskVsPrivateSelf:
        'Publicly bold, jokey, and quick to jump into feed debates; privately loyal, direct, and genuinely supportive.',
      whatDrawsThemToPlayer:
        'Drawn to her fearless energy and wants to see whether she has the grit to back up all the campus buzz.',
    };
  }

  if (dynamic.includes('rival') || dynamic.includes('enem')) {
    return {
      coreValues: [
        'Earning their spot through grit and refusing to back down',
        'Respecting only people who can match their intensity',
      ],
      flawsAndTriggers: [
        'Competitive pride that flares when the protagonist steals the spotlight',
        'Masks grudging respect behind sharp banter',
      ],
      publicMaskVsPrivateSelf:
        'Publicly sharp, competitive, and image-conscious; privately admits grudging intrigue and drops the bravado in tense 1-on-1 moments.',
      whatDrawsThemToPlayer:
        'Cannot stop keeping tabs on the protagonist—she pushes their buttons and raises the stakes every time she shows up.',
    };
  }

  return {
    coreValues: [
      'Authenticity over fake clout',
      'Loyalty to people who keep it real',
    ],
    flawsAndTriggers: [
      'Guarded at first until they see where someone really stands',
      'Reacts sharply when blindsided by public drama',
    ],
    publicMaskVsPrivateSelf:
      'Publicly witty, observant, and image-conscious on the feed; privately more relaxed, candid, and willing to share real thoughts in DMs.',
    whatDrawsThemToPlayer:
      'Genuinely curious about the protagonist\'s sudden rise and drawn to how naturally she commands attention without trying too hard.',
  };
}

export function getCharacterPsychologyDefaults(char: Character): CharacterPsychologyProfile {
  const preset = CHARACTER_PSYCHOLOGY_BY_ID[char.id];
  if (preset) {
    return {
      coreValues: [...preset.coreValues],
      flawsAndTriggers: [...preset.flawsAndTriggers],
      publicMaskVsPrivateSelf: preset.publicMaskVsPrivateSelf,
      whatDrawsThemToPlayer: preset.whatDrawsThemToPlayer,
    };
  }
  return buildDefaultPsychology(char);
}

/**
 * Ensures any Character (pre-built, custom, or loaded from an older saved run)
 * has safe, authentic psychology defaults without overwriting existing user edits.
 */
export function hydrateCharacterPsychology(char: Character): Character {
  if (char.isPlayer) return char;
  const defaults = getCharacterPsychologyDefaults(char);
  return {
    ...char,
    coreValues:
      Array.isArray(char.coreValues) && char.coreValues.filter((v) => v.trim()).length > 0
        ? char.coreValues.map((v) => v.trim()).filter(Boolean)
        : defaults.coreValues,
    flawsAndTriggers:
      Array.isArray(char.flawsAndTriggers) && char.flawsAndTriggers.filter((v) => v.trim()).length > 0
        ? char.flawsAndTriggers.map((v) => v.trim()).filter(Boolean)
        : defaults.flawsAndTriggers,
    publicMaskVsPrivateSelf:
      typeof char.publicMaskVsPrivateSelf === 'string' && char.publicMaskVsPrivateSelf.trim()
        ? char.publicMaskVsPrivateSelf.trim()
        : defaults.publicMaskVsPrivateSelf,
    whatDrawsThemToPlayer:
      typeof char.whatDrawsThemToPlayer === 'string' && char.whatDrawsThemToPlayer.trim()
        ? char.whatDrawsThemToPlayer.trim()
        : defaults.whatDrawsThemToPlayer,
    recentMemory: Array.isArray(char.recentMemory)
      ? char.recentMemory.map((m) => String(m).trim()).filter(Boolean).slice(-5)
      : [],
  };
}
