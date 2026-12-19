/*
  Atlas of Feeling — data
  Structure follows three well-known models:
    • Plutchik's wheel of emotions (8 core emotions, 3 intensity levels, blends / "dyads")
    • Ekman's basic emotions (six of Plutchik's eight overlap)
    • Willcox's Feelings Wheel (core → secondary feelings)
  "signal" / "need" lines draw on the functional view of emotion used in
  Emotion-Focused Therapy and other adaptive-emotion frameworks.

  Words inside each feeling are ordered from MILD → INTENSE.
  Core order matches Plutchik's wheel: opposites sit 4 apart (joy↔sadness, trust↔disgust,
  fear↔anger, surprise↔anticipation); neighbours blend into dyads (see DYADS).
*/

const EMOTIONS = [
  {
    id: 'joy', name: 'Joy', color: '#D5A63F', ekman: true,
    ladder: ['Serenity', 'Joy', 'Ecstasy'],
    signal: 'Something is going well — you feel safe, connected, or making progress.',
    need: 'To savor it, share it, and notice what made it possible.',
    feelings: [
      { name: 'Content',   words: ['at ease', 'comfortable', 'content', 'satisfied', 'peaceful', 'serene', 'fulfilled', 'blissful'] },
      { name: 'Happy',     words: ['glad', 'cheerful', 'happy', 'delighted', 'joyful', 'jubilant', 'overjoyed', 'ecstatic'] },
      { name: 'Playful',   words: ['amused', 'silly', 'mischievous', 'playful', 'giddy', 'gleeful', 'exuberant', 'boisterous'] },
      { name: 'Proud',     words: ['pleased', 'capable', 'accomplished', 'proud', 'confident', 'triumphant', 'victorious', 'exultant'] },
      { name: 'Grateful',  words: ['appreciative', 'thankful', 'grateful', 'touched', 'moved', 'humbled', 'blessed', 'overflowing'] },
      { name: 'Energized', words: ['refreshed', 'lively', 'upbeat', 'energized', 'vibrant', 'thrilled', 'exhilarated', 'euphoric'] }
    ]
  },
  {
    id: 'trust', name: 'Trust', color: '#8DA45E', ekman: false,
    ladder: ['Acceptance', 'Trust', 'Admiration'],
    signal: 'This person, place, or group feels safe and dependable.',
    need: 'Closeness, reliability, and room to be open.',
    feelings: [
      { name: 'Accepting', words: ['tolerant', 'open', 'receptive', 'accepting', 'welcoming', 'understanding', 'compassionate', 'embracing'] },
      { name: 'Secure',    words: ['settled', 'safe', 'reassured', 'steady', 'secure', 'grounded', 'protected', 'unshakable'] },
      { name: 'Connected', words: ['friendly', 'warm', 'included', 'close', 'connected', 'bonded', 'intimate', 'inseparable'] },
      { name: 'Admiring',  words: ['respectful', 'appreciative', 'impressed', 'admiring', 'inspired', 'reverent', 'adoring', 'worshipful'] },
      { name: 'Loving',    words: ['fond', 'caring', 'affectionate', 'tender', 'loving', 'cherishing', 'passionate', 'besotted'] },
      { name: 'Loyal',     words: ['reliable', 'dependable', 'faithful', 'committed', 'loyal', 'steadfast', 'devoted', 'unwavering'] }
    ]
  },
  {
    id: 'fear', name: 'Fear', color: '#4F8B80', ekman: true,
    ladder: ['Apprehension', 'Fear', 'Terror'],
    signal: 'A threat may be near — real or imagined.',
    need: 'Safety, information, and either a plan or a pause.',
    feelings: [
      { name: 'Worried',      words: ['uneasy', 'concerned', 'nervous', 'worried', 'anxious', 'troubled', 'distressed', 'dreading'] },
      { name: 'Insecure',     words: ['hesitant', 'unsure', 'self-conscious', 'doubtful', 'insecure', 'inadequate', 'powerless', 'helpless'] },
      { name: 'Overwhelmed',  words: ['pressured', 'stretched', 'swamped', 'overloaded', 'overwhelmed', 'flooded', 'buried', 'drowning'] },
      { name: 'Scared',       words: ['wary', 'alarmed', 'jumpy', 'scared', 'frightened', 'afraid', 'horrified', 'petrified'] },
      { name: 'Threatened',   words: ['suspicious', 'guarded', 'intimidated', 'threatened', 'cornered', 'targeted', 'hunted', 'terrorized'] },
      { name: 'Panicked',     words: ['jittery', 'tense', 'rattled', 'shaken', 'frantic', 'panicked', 'hysterical', 'terrified'] }
    ]
  },
  {
    id: 'surprise', name: 'Surprise', color: '#5F94B0', ekman: true,
    ladder: ['Distraction', 'Surprise', 'Amazement'],
    signal: 'Something unexpected broke your prediction.',
    need: 'A moment to orient, then to work out whether it’s good, bad, or neutral.',
    feelings: [
      { name: 'Startled',    words: ['taken aback', 'startled', 'jolted', 'jarred', 'shocked', 'stunned', 'floored', 'shaken'] },
      { name: 'Confused',    words: ['puzzled', 'perplexed', 'confused', 'mystified', 'baffled', 'bewildered', 'disoriented', 'flummoxed'] },
      { name: 'Amazed',      words: ['impressed', 'struck', 'amazed', 'astonished', 'astounded', 'awestruck', 'spellbound', 'flabbergasted'] },
      { name: 'Wonder',      words: ['intrigued', 'fascinated', 'captivated', 'enchanted', 'entranced', 'mesmerized', 'transfixed', 'awed'] },
      { name: 'Distracted',  words: ['sidetracked', 'scattered', 'distracted', 'absent-minded', 'unfocused', 'foggy', 'dazed', 'zoned out'] },
      { name: 'Speechless',  words: ['at a loss', 'tongue-tied', 'lost for words', 'speechless', 'dumbstruck', 'stupefied', 'gobsmacked', 'thunderstruck'] }
    ]
  },
  {
    id: 'sadness', name: 'Sadness', color: '#60709F', ekman: true,
    ladder: ['Pensiveness', 'Sadness', 'Grief'],
    signal: 'You’ve lost something that mattered, or you’re missing it.',
    need: 'Comfort, rest, and permission to let it land.',
    feelings: [
      { name: 'Lonely',        words: ['withdrawn', 'left out', 'alone', 'isolated', 'lonely', 'abandoned', 'forsaken', 'desolate'] },
      { name: 'Disappointed',  words: ['let down', 'deflated', 'disappointed', 'discouraged', 'disillusioned', 'dejected', 'crushed', 'devastated'] },
      { name: 'Hurt',          words: ['bruised', 'stung', 'hurt', 'wounded', 'aching', 'heartbroken', 'shattered', 'tormented'] },
      { name: 'Despairing',    words: ['gloomy', 'glum', 'downcast', 'hopeless', 'despondent', 'defeated', 'despairing', 'anguished'] },
      { name: 'Drained',       words: ['tired', 'weary', 'flat', 'listless', 'depleted', 'exhausted', 'numb', 'empty'] },
      { name: 'Ashamed',       words: ['sorry', 'regretful', 'sheepish', 'embarrassed', 'guilty', 'ashamed', 'humiliated', 'mortified'] }
    ]
  },
  {
    id: 'disgust', name: 'Disgust', color: '#8D6C9B', ekman: true,
    ladder: ['Boredom', 'Disgust', 'Loathing'],
    signal: 'Something feels contaminating, wrong, or not worth your energy.',
    need: 'Distance, a boundary, or a change.',
    feelings: [
      { name: 'Bored',          words: ['indifferent', 'unmoved', 'uninterested', 'bored', 'restless', 'apathetic', 'jaded', 'fed up'] },
      { name: 'Repulsed',       words: ['put off', 'uncomfortable', 'queasy', 'grossed out', 'repulsed', 'revolted', 'sickened', 'nauseated'] },
      { name: 'Disapproving',   words: ['skeptical', 'disapproving', 'critical', 'judgmental', 'disdainful', 'condemning', 'scandalized', 'appalled'] },
      { name: 'Contemptuous',   words: ['dismissive', 'condescending', 'patronizing', 'scornful', 'contemptuous', 'derisive', 'sneering', 'withering'] },
      { name: 'Averse',         words: ['reluctant', 'resistant', 'wary', 'averse', 'repelled', 'offended', 'aghast', 'horrified'] },
      { name: 'Hateful',        words: ['distant', 'cold', 'bitter', 'hateful', 'venomous', 'detesting', 'abhorring', 'loathing'] }
    ]
  },
  {
    id: 'anger', name: 'Anger', color: '#B9534A', ekman: true,
    ladder: ['Annoyance', 'Anger', 'Rage'],
    signal: 'A boundary was crossed, or something is blocking what you want.',
    need: 'To set a limit, be heard, or take action — safely.',
    feelings: [
      { name: 'Irritated',   words: ['bothered', 'put out', 'annoyed', 'irked', 'irritated', 'agitated', 'aggravated', 'exasperated'] },
      { name: 'Frustrated',  words: ['impatient', 'stalled', 'frustrated', 'thwarted', 'stymied', 'stonewalled', 'fuming'] },
      { name: 'Resentful',   words: ['grudging', 'sour', 'envious', 'jealous', 'resentful', 'bitter', 'aggrieved', 'embittered'] },
      { name: 'Hostile',     words: ['defensive', 'prickly', 'snappy', 'sarcastic', 'confrontational', 'combative', 'hostile', 'aggressive'] },
      { name: 'Malevolent',  words: ['unkind', 'mean', 'spiteful', 'vindictive', 'malicious', 'wicked', 'sinister', 'evil', 'diabolical'] },
      { name: 'Furious',     words: ['heated', 'mad', 'incensed', 'infuriated', 'seething', 'livid', 'furious', 'enraged', 'wrathful'] }
    ]
  },
  {
    id: 'anticipation', name: 'Anticipation', color: '#CF7C47', ekman: false,
    ladder: ['Interest', 'Anticipation', 'Vigilance'],
    signal: 'Something ahead matters — an opportunity, a task, or a risk.',
    need: 'Information, preparation, and a clear next step.',
    feelings: [
      { name: 'Curious',     words: ['attentive', 'interested', 'curious', 'inquisitive', 'engaged', 'absorbed', 'engrossed', 'fixated'] },
      { name: 'Hopeful',     words: ['wishful', 'hopeful', 'encouraged', 'optimistic', 'expectant', 'buoyant', 'certain', 'resolute'] },
      { name: 'Eager',       words: ['willing', 'keen', 'eager', 'enthusiastic', 'excited', 'fired up', 'pumped', 'raring to go'] },
      { name: 'Vigilant',    words: ['aware', 'watchful', 'alert', 'ready', 'on guard', 'braced', 'vigilant', 'hypervigilant'] },
      { name: 'Determined',  words: ['motivated', 'purposeful', 'focused', 'driven', 'determined', 'ambitious', 'tenacious', 'relentless'] },
      { name: 'Daring',      words: ['adventurous', 'spirited', 'bold', 'daring', 'audacious', 'fearless', 'reckless', 'thrill-seeking'] }
    ]
  }
];

/* Plutchik's primary dyads: DYADS[i] is the blend of core i and core i+1 (wrapping). */
const DYADS = ['Love', 'Submission', 'Awe', 'Disapproval', 'Remorse', 'Contempt', 'Aggressiveness', 'Optimism'];
