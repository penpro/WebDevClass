// check-in.js: desires, limits and aftercare.
// Loaded by the page and by the server. See ../engine.js for the shape.

(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('../engine'));
  else (root.TOOLS = root.TOOLS || {})['check-in'] = make(root.ToolboxEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
'use strict';
const { mean, clip, scales, when, answered } = E;

const SCALE = [
  ['Hard no', 'Never. Your partner doesn’t raise it again; you can, if you ever want to.'],
  ['No?', 'No, with a question mark. Fine to talk about. Nothing happens.'],
  ['Yes, but not yet', 'Something has to be true first. You can say what.'],
  ['Yes, I’m willing', 'Not a craving of mine, but I’d gladly do it with you.'],
  ['Yes, please', 'I want this.']
];

// Question kinds
//   s: scale          s2: scale, asked from both sides
//   one / many: pick from a list          t: free text
const s = (id, q, hint) => ({ id, kind: 's', q, hint });
const s2 = (id, q, hint) => ({ id, kind: 's2', q, hint });
const one = (id, q, opts, hint) => ({ id, kind: 'one', q, opts, hint });
const many = (id, q, opts, hint) => ({ id, kind: 'many', q, opts, hint });
const t = (id, q, hint) => ({ id, kind: 't', q, hint });
const h = (title, sides) => ({ heading: title, sides });

const FULL = [
  {
    title: 'Before you start',
    intro: [
      'Take this in as many sittings as you like. Skip anything. Stop anywhere. A blank isn’t a yes, and it isn’t a problem to be followed up.',
      'A yes in here means “I’d like to plan this with you.” It is never consent to a particular night, and any answer can change without a reason.'
    ],
    legend: true,
    privacy: true,
    items: [
      t('free-no', 'What makes it hard to tell your partner no, when it is hard?', 'Being tired, not wanting to disappoint, already having started, something else.'),
      t('free-look', 'What does your no look like before you say it out loud?', 'Going quiet, joking, getting very agreeable. The tells worth learning.'),
      one('free-how', 'When something here needs talking about, how would you rather do it?', ['Out loud, clothed, somewhere neutral', 'In bed, in the dark', 'In writing first', 'On a walk or a drive', 'You ask, I’ll answer']),
      t('free-why', 'What are you hoping comes out of this?')
    ]
  },
  {
    title: 'Roles and names',
    quote: ['In such a relation only one can be hammer and the other anvil.', 'Severin, in Sacher-Masoch’s Venus in Furs, 1870'],
    intro: ['Severin is sure there are two positions and that they are fixed. Plenty of people find they are one with one person, the other with someone else, or both by Thursday.'],
    note: [
      'Dominant/submissive (D/s) is the broad term for agreed authority. Master/slave (M/s) usually means the authority is standing rather than switched on for a scene. Caregiver/little, including DDlg, puts care and structure at the center. People use all of these differently, so what matters is your definition.',
      'The clinical guidelines written by Sprott, Herbitter, Grant, Moser and Kleinplatz (2023) came out of two years’ work by 20 clinicians and researchers, prompted by how often kinky clients meet well-meaning but unprepared therapists.'
    ],
    items: [
      h('Which of these would you want between us?', ['Me leading', 'Me yielding']),
      s2('role-scene', 'Dominant and submissive, for a scene'),
      s2('role-standing', 'Dominant and submissive, as a standing part of us'),
      s2('role-ms', 'Master or Mistress, and slave', 'Ownership as the shared idea, inside limits you both set.'),
      s2('role-tpe', 'Total power exchange', 'Agreed authority over most of daily life, around the clock.'),
      s2('role-cg', 'Caregiver and little', 'Two adults. One tends, one gets to put things down.'),
      s2('role-sm', 'Giving and taking pain for its own sake'),
      s2('role-primal', 'Primal: chasing, wrestling, biting, no script'),
      s2('role-pet', 'Owner and pet'),
      h('How it lives'),
      one('role-where', 'Where would you want a dynamic to live?', ['Only in bed', 'On evenings we choose', 'Quietly under most days', 'All the time', 'I don’t know yet']),
      one('role-mix', 'If there’s more than one dynamic between you, how should they fit together?', ['All mixed together', 'I choose, each time', 'My partner chooses, each time', 'Some nights chosen, some nights loose', 'There’s only one, or none', 'I don’t know yet']),
      t('role-called', 'What do you like being called? What would you like to call your partner?'),
      t('role-never', 'Any words that are never funny and never hot?')
    ]
  },
  {
    title: 'Accelerator and brakes',
    intro: ['Arousal has an accelerator and a brake, and they work separately. “Not in the mood” is often a foot on the brake rather than an empty tank.'],
    note: [
      'This is the dual control model (Bancroft and Janssen). Graham, Sanders and Milhausen built a women’s inventory from it, the SESII-W. Its excitation factors are arousability, sexual power dynamics, smell, partner characteristics and setting. Its inhibition factors are relationship importance, arousal contingency and concerns about sexual function.',
      'The questions below borrow those themes in plain words. They are not the instrument and can’t be scored.'
    ],
    items: [
      many('gas', 'What reliably presses the accelerator?', ['Being wanted first', 'Being told what to do', 'Being the one in charge', 'Watching my partner be good at something', 'Smell', 'Risk of being caught', 'A long build-up', 'Being talked to', 'Being read to', 'Feeling safe', 'Feeling a little unsafe', 'An argument, resolved']),
      many('brake', 'What presses the brake?', ['Feeling unattractive', 'An unresolved argument', 'Work still in my head', 'Pressure to finish', 'Things having to go in one exact order', 'Being rushed', 'Being watched too closely', 'Mess or noise in the house', 'Worry about my body cooperating', 'Not feeling close that day']),
      t('gas-true', 'When did you last feel completely switched on? What was in the room?'),
      t('brake-off', 'What takes your foot off the brake fastest?'),
      s('gas-ask', 'Being asked “gas or brake?” in the middle of things')
    ]
  },
  {
    title: 'Hands, rope, voice',
    intro: ['Two rows for each, because wanting to do something and wanting it done to you are different questions.'],
    items: [
      h('Restraint', ['Done to me', 'Done by me']),
      s2('b-held', 'Held down by hand'),
      s2('b-cuffs', 'Cuffs, straps or rope', 'Safety shears within reach, and nobody tied is left alone.'),
      s2('b-blind', 'Blindfold'),
      s2('b-gag', 'Gag', 'Needs a signal that isn’t a word, such as a dropped object.'),
      s2('b-collar', 'Collar or leash'),
      h('Sensation', ['Done to me', 'Done by me']),
      s2('n-hand', 'Spanking, by hand'),
      s2('n-tool', 'Paddle, belt, crop or flogger'),
      s2('n-hair', 'Hair pulling'),
      s2('n-marks', 'Biting, scratching, marks that last'),
      s2('n-temp', 'Wax or ice'),
      s2('n-slap', 'A slap to the face'),
      s2('n-neck', 'A hand on the throat'),
      h('Control', ['Done to me', 'Done by me']),
      s2('c-permission', 'Having to ask permission to come'),
      s2('c-deny', 'Being kept on the edge, or denied'),
      s2('c-wait', 'Being made to wait, or hold still'),
      s2('c-wear', 'Choosing what the other wears'),
      s2('c-task', 'Instructions to carry out while apart'),
      s2('c-use', 'Being used, at a time we both agreed'),
      h('Voice', ['Said to me', 'Said by me']),
      s2('v-praise', 'Praise'),
      s2('v-order', 'Plain orders'),
      s2('v-filth', 'Filthy talk'),
      s2('v-degrade', 'Degrading names', 'Worth listing the allowed ones in the box below.'),
      h('Other'),
      s('o-toys', 'Toys'),
      s('o-anal', 'Anal'),
      s('o-tears', 'Continuing through tears, when you’ve said beforehand that tears are fine'),
      s('o-photo', 'Photos or video that stay between us'),
      s('o-others', 'Anyone else involved, even just watching'),
      t('b-body', 'Anything about your body to know?', 'Joints, old injuries, medication, places not to touch, birth control, what hurts in the bad way.'),
      t('b-missing', 'What’s missing from this list?')
    ]
  },
  {
    title: 'Ownership and protocol',
    quote: ['He on the contrary binds himself on his word of honor as a man and nobleman, that hereafter he will be her slave until such time that she herself sets him at liberty again.', 'The contract in Venus in Furs, trans. Fernanda Savage'],
    intro: ['Severin gets his contract, and it is a terrible one. Before the questions about ours, take a pen to his.'],
    note: [
      'Dancer, Kleinplatz and Moser (2006) surveyed 146 people living as full-time slaves. The power difference showed up in ordinary things: chores, money, morning and evening routines. Against the image of total submission, respondents used their own judgment when it was in their interest, and described the relationships as lasting and satisfying.',
      'Deleuze’s reading in Coldness and Cruelty: Masoch’s world runs on contracts, which need someone persuaded. Sade’s libertines despise contracts and want institutions, which don’t have to ask.'
    ],
    items: [
      many('k-strike', 'Which of Severin’s terms would you strike?', ['He has no way to end it; only she can', 'He must obey every wish', 'Any kindness counts as “an extraordinary mercy”', 'She may punish the slightest fault', 'She may hurt him just to pass the time', 'He gives up his name', 'She may kill him', 'He can never hold it against her afterwards', 'Her only duty is to wear the furs']),
      t('k-missing', 'What should a contract like that have had in it?'),
      h('Would you want', ['Me holding it', 'Me under it']),
      s2('p-rules', 'A few standing rules'),
      s2('p-ritual', 'A ritual to begin and end', 'Kneeling, a phrase, putting something on and taking it off.'),
      s2('p-speech', 'Titles or a way of speaking, in private'),
      s2('p-service', 'Service: tasks done well, for the other’s pleasure'),
      s2('p-routine', 'Say over routines: bedtime, food, exercise'),
      s2('p-correct', 'Agreed consequences for a broken rule'),
      s2('p-token', 'A collar or token worn in daily life'),
      s2('p-paper', 'A written agreement, with an end date'),
      h('What nobody gets authority over'),
      many('p-outside', 'Which of these stay entirely yours, whatever else we agree?', ['My work', 'My money', 'My friends and family', 'My phone and messages', 'Medical decisions', 'Contraception', 'Sleep', 'Therapy', 'Leaving']),
      t('p-end', 'How would either of us end it, without having to win an argument first?')
    ]
  },
  {
    title: 'Consensual non-consent',
    intro: [
      'Playing at force, between two people who have agreed exactly what the game is. “No” and “stop” can become part of the script only because another word has taken over their job. That word always works, for either of us, and using it needs no explanation.',
      'Nothing marked yes here is permission. Each scene gets its own conversation.'
    ],
    note: [
      'Critelli and Bivona’s 2008 review found that between 31% and 57% of women have had fantasies of being forced, and for 9% to 17% they were frequent or a favorite. Bivona, Critelli and Clark (2012) found stronger arousal to these fantasies among women higher in erotophilia, self-esteem and openness to fantasy. Someone fantasizing controls every detail, which is exactly what a victim does not have.',
      'In the NCSF’s 2014 survey, 29% of respondents said a negotiated limit or safeword had been violated at some point. It was self-selected, but it is reason enough to plan for a safeword that isn’t heard or isn’t said.',
      'Freezing and going far away are common responses to threat, and a frozen person can’t use a safeword. So the person leading watches for it and checks.'
    ],
    items: [
      h('Which of these interest you?', ['Me resisting', 'Me overpowering']),
      s2('x-resist', 'Saying no and being ignored, while the safeword stays live'),
      s2('x-over', 'A real struggle, and losing it'),
      s2('x-chase', 'Being hunted through the house'),
      s2('x-stranger', 'Playing strangers'),
      s2('x-captive', 'Captor and captive, or interrogation'),
      s2('x-surprise', 'Not knowing when, inside a window we agreed'),
      s2('x-wake', 'Being woken by touch', 'Agreed for that night. Someone asleep can’t use a safeword, so it waits until you’re awake and answering.'),
      s2('x-bargain', 'Being talked, bribed or blackmailed into it, as a story'),
      h('The rules that hold it up'),
      t('x-word', 'Your word for stop, and your word for slow down'),
      t('x-signal', 'Your signal when you can’t speak'),
      t('x-freeze', 'How would your partner know you’d gone somewhere else, rather than deeper in?', 'What it looks like from outside, and what to do about it.'),
      many('x-before', 'What has to be true before any scene like this?', ['Agreed that same day', 'Written down', 'Both sober', 'Slept and fed', 'No fight that week', 'We’ve done a gentler version', 'I’m the one who starts it', 'Nothing hard at work that day', 'Next morning free']),
      t('x-never', 'What must never appear in the story, even as a story?')
    ]
  },
  {
    title: 'Being looked after',
    intro: ['Caregiver and little dynamics, DDlg among them, are between adults. What’s on offer is usually permission: to be small in the sense of not in charge, to be fussed over, to have someone else keep track. Whoever does the caring needs looking after too.'],
    note: ['There’s little peer-reviewed research on this one. What we found was community writing rather than studies, so treat claims about why people want it as their accounts of themselves. Many describe it as mostly or entirely non-sexual.'],
    items: [
      h('What appeals?', ['Being cared for', 'Doing the caring']),
      s2('d-names', 'Pet names, and “good girl” or its equivalent'),
      s2('d-title', 'A title for the caregiver, such as Daddy or Mommy'),
      s2('d-tend', 'Being bathed, fed, dressed, hair brushed'),
      s2('d-bed', 'A bedtime, and someone who notices'),
      s2('d-rules', 'Gentle rules: water, meals, phone down'),
      s2('d-correct', 'Fond correction when they’re ignored'),
      s2('d-soft', 'Comfort things: blankets, films, being read to'),
      s2('d-decide', 'Not having to make a single decision for an evening'),
      h('What it means'),
      one('d-sex', 'Where does sex sit with this?', ['Kept completely separate', 'The titles can come to bed, the rest can’t', 'It’s all one thing for me', 'This isn’t for me', 'I don’t know yet']),
      t('d-word', 'If a title like Daddy does something for you, what does it mean? If it does nothing, or worse, say that.'),
      t('d-carry', 'What do you carry all day that you’d like to put down?')
    ]
  },
  {
    title: 'The library',
    intro: ['Books let you want something on the page that you’d never want in the room. Treat these as questions about taste.'],
    note: [
      'Sade’s libertines never ask, and that refusal is the point of them. Masoch’s Severin has to coax his tormentor into existence. In Pauline Réage’s Story of O, O is asked for her agreement by men who have made refusing expensive, which is a good test case for what a yes is worth.',
      'Angela Carter argued in The Sadeian Woman that Sade was useful to women because he treated sex as politics. Much of Sade involves victims who are children or who are killed, so choose passages before reading aloud.'
    ],
    items: [
      h('Which rooms would you walk into?'),
      s('l-sade', 'Sade: blasphemy, excess, a lecture on philosophy at the worst possible moment'),
      s('l-masoch', 'Masoch: furs, cold composure, a signed page, being made to wait'),
      s('l-o', 'Story of O: silence, ritual, a ring, being given'),
      s('l-laclos', 'Dangerous Liaisons: seduction as strategy, letters as weapons'),
      s('l-nin', 'Anaïs Nin: heat with an inner life'),
      s('l-carter', 'Angela Carter: the fairy tale where the girl turns out to have teeth'),
      s('l-cleland', 'Fanny Hill: cheerful, absurdly euphemistic, unashamed'),
      h('With the book open'),
      s2('l-read', 'Reading aloud while the other tries to keep composure'),
      s('l-write', 'Writing each other a scene, to be read and not necessarily done'),
      s('l-act', 'Choosing a passage and staging it'),
      t('l-scene', 'A scene from any book or film that has never left you'),
      t('l-page', 'Something you want to stay on the page')
    ]
  },
  {
    title: 'Afterwards',
    intro: ['The come-down can arrive in minutes or two days later, and it happens to whoever was leading as well.'],
    note: ['Sagarin and colleagues (2009) measured 58 practitioners before and after scenes. Cortisol rose during the scene in those who were bound, receiving or following orders. When a scene went well, stress fell afterwards and couples felt closer. “Drop” itself is described everywhere in the community, but we found no study that measures it or tests what aftercare does for it.'],
    items: [
      many('a-want', 'What do you want straight afterwards?', ['To be held', 'Not to be touched for a bit', 'Water and something sweet', 'A shower', 'Quiet', 'To talk it through', 'To laugh', 'To be told I did well', 'To be told my partner is all right', 'To sleep', 'To be left alone, nearby']),
      t('a-not', 'What’s the wrong thing to do or say?'),
      s('a-next', 'A message the next day asking how it sits'),
      s('a-two', 'A proper talk within two days, with clothes on'),
      t('a-drop', 'What does a drop look like in you, and what helps?'),
      t('a-other', 'What do you want to know about how it was for your partner?')
    ]
  },
  {
    title: 'What you’ve lived through',
    keep: true,
    apart: true,
    intro: [
      'The next four sections are a trauma history. They name things plainly. All of it is optional. You choose whether to share it, and you can hide any single answer.',
      'You don’t have to describe anything. Ticking a box is enough. Do it on a day with nothing hard after it, stop whenever you like, and come back or don’t.',
      'If it stirs something up: in the US, RAINN is at 1-800-656-4673 for sexual violence, and 988 is there for any crisis, day or night.'
    ],
    note: [
      'This covers the ground a clinician’s history would, in plain words. It isn’t a validated instrument, has no score, and can’t diagnose anything.',
      'Kink isn’t evidence of trauma. In a national Australian survey (Richters and colleagues, 2008), people who’d done BDSM in the past year were no more likely than others to have been sexually coerced. Plenty of people have both, and it’s worth knowing where they touch.',
      'Nothing here is meant to bring back a memory. If something is unclear, leave it unclear.'
    ],
    items: [
      one('tr-depth', 'How do you want your partner to treat what’s in these sections?', ['Read it, and don’t bring it up', 'Read it, then let me start the conversation', 'Ask me about it, gently', 'Go through it together', 'I don’t know yet']),
      many('tr-child', 'Before you were 18, which of these happened?', ['Sexual abuse', 'Being hit or beaten', 'Being insulted, humiliated or threatened', 'Going without food, care or supervision', 'Violence between adults at home', 'Someone at home drinking or using drugs', 'Someone at home with a serious mental illness', 'A parent in prison', 'Being left, or taken into care', 'Death of someone close', 'Bullying', 'Serious illness or surgery', 'Violence or danger outside home', 'Strict religious or purity control', 'None of these']),
      many('tr-adult', 'And since then?', ['Sexual assault or coercion', 'Violence from a partner', 'Being controlled by a partner: money, movement, contact', 'Stalking', 'Violence from someone else', 'A serious accident or injury', 'Losing someone suddenly', 'Pregnancy loss or a traumatic birth', 'Medical trauma', 'War or disaster', 'Harm I saw or heard about through work', 'None of these']),
      one('tr-help', 'Have you worked on any of it with a therapist?', ['Yes, and I’m still in it', 'Yes, and it’s mostly settled', 'I started and stopped', 'No, but I’d like to', 'No, and I don’t want to'])
    ]
  },
  {
    title: 'Sexual abuse in childhood',
    keep: true,
    apart: true,
    intro: [
      'About anything sexual that someone did to you, or had you do, before you were 18. Skip the whole section if it doesn’t apply, or if today isn’t the day.',
      'Whatever you did or didn’t do, it belongs to the person who did it.'
    ],
    note: [
      'Freezing, going along, and keeping quiet are common ways for a child to survive something they can’t stop. They aren’t agreement.',
      'A body can respond, even to orgasm, during something unwanted. Levin and van Berlo’s 2004 review concluded that arousal isn’t evidence of consent. This is one of the most common sources of shame, and one of the least talked about.',
      'Many people don’t tell anyone until they’re adults, and some never do. How the first person reacted often matters for a long time afterwards.'
    ],
    items: [
      one('cs-any', 'Did this happen to you?', ['Yes', 'I think so, but I’m not sure it counts', 'Something’s there, but I don’t remember clearly', 'No', 'I’d rather not say']),
      h('Who'),
      many('cs-family', 'In the family', ['Father', 'Mother', 'Step-parent, or a parent’s partner', 'Brother, sister or step-sibling', 'Grandparent', 'Uncle or aunt', 'Cousin', 'Foster or adoptive family', 'Another relative']),
      many('cs-who', 'Outside the family', ['Family friend', 'Neighbor', 'Babysitter', 'Teacher or coach', 'Clergy, or someone from church', 'Doctor, therapist or carer', 'Another child or teenager', 'A boyfriend or girlfriend', 'Someone online', 'A stranger', 'Someone else']),
      many('cs-tie', 'What were they to you?', ['Someone I loved', 'Someone I lived with', 'Someone I depended on', 'Someone I was told to obey', 'Someone everyone admired', 'Someone I was already afraid of', 'Someone I barely knew', 'More than one person, separately', 'More than one person, together']),
      h('When'),
      many('cs-age', 'How old were you?', ['Under 6', '6 to 9', '10 to 12', '13 to 15', '16 or 17', 'I’m not sure']),
      one('cs-long', 'How long did it go on?', ['Once', 'A few times', 'Months', 'Years', 'It stopped and started', 'I’m not sure']),
      many('cs-end', 'What ended it?', ['I got older', 'I told someone', 'Someone found out', 'They left, or died', 'I left', 'I fought back or refused', 'They stopped, and I don’t know why', 'It didn’t really end until I was an adult']),
      h('What it involved'),
      many('cs-what', 'In broad terms', ['Sexual comments or questions', 'Being watched, or made to watch', 'Being shown pornography', 'Being touched', 'Being made to touch them', 'Oral, vaginal or anal contact', 'Pictures or video', 'Something online only', 'Being passed to, or paid for by, someone else', 'I don’t want to say']),
      many('cs-how', 'How did they do it?', ['Slowly, building trust first', 'Gifts, money or special treatment', 'Saying it was love', 'Saying it was normal, a game, or a lesson', 'Saying I wanted it, or started it', 'Making it a secret', 'Guilt', 'Threatening me', 'Threatening someone I loved', 'Saying the family would break up', 'Using authority or religion', 'Alcohol', 'Drugs', 'While I was asleep or passed out', 'Holding or tying me down', 'Physical force', 'Beating or other violence', 'A weapon', 'Keeping pictures to use against me']),
      many('cs-hurt', 'Was there physical harm?', ['Pain', 'Injury', 'Infection', 'Pregnancy', 'Lasting effects on my body', 'No', 'I’m not sure']),
      h('Getting through it'),
      many('cs-did', 'What did you do at the time?', ['Froze', 'Went somewhere else in my head', 'Went along, to get it over with', 'Tried to please them', 'Fought', 'Hid, or avoided them', 'Tried to protect someone else', 'Told someone', 'Pretended it hadn’t happened', 'Lost the memory for a while']),
      many('cs-mixed', 'Did any of these make it more confusing?', ['My body responded', 'I liked the attention', 'I loved them', 'I went back', 'They were kind at other times', 'It was the only affection I got', 'I did something to another child', 'I didn’t know it was wrong until later'], 'These are common, and none of them make it your fault. If one is hard to hold alone, it’s a good one to take to a therapist.'),
      h('Telling'),
      many('cs-told', 'Who have you told?', ['No one, until this', 'A parent', 'Another relative', 'A friend', 'A teacher or other adult', 'A therapist', 'The police or child services', 'A past partner', 'My partner now']),
      many('cs-heard', 'How did people respond?', ['They believed me', 'They protected me', 'They got angry on my behalf', 'They didn’t believe me', 'They blamed me', 'They told me to keep quiet', 'They already knew', 'They did nothing', 'They fell apart, and I looked after them', 'They took the other person’s side', 'It was reported', 'There were charges']),
      one('cs-now', 'Is the person who did it in your life now?', ['No', 'They’ve died', 'Yes, at family events', 'Yes, regularly', 'Yes, and I have no choice about it', 'I don’t know where they are', 'There was more than one, and it varies']),
      many('cs-believe', 'What do you still believe on a bad day, even if you know better?', ['It was my fault', 'I should have stopped it', 'I should have told', 'I’m damaged', 'I’m dirty', 'It made me this way', 'Nobody will stay if they know', 'Love always costs something', 'My body isn’t mine', 'I can’t trust my own judgment', 'I might hurt someone too', 'None of these']),
      t('cs-word', 'What words do you use for it, and for the person? Which words do you hate?'),
      t('cs-more', 'Anything you want known that wasn’t on a list', 'As much or as little as you like.')
    ]
  },
  {
    title: 'Sexual violence as an adult',
    keep: true,
    apart: true,
    intro: ['The same kind of questions, about anything since you turned 18.'],
    items: [
      one('sv-any', 'Did this happen to you?', ['Yes, once', 'Yes, more than once', 'I think so, but I’m not sure it counts', 'No', 'I’d rather not say']),
      many('sv-who', 'Who was it?', ['A partner or spouse', 'An ex', 'A date', 'A friend', 'Someone from work', 'A family member', 'Someone in a professional role', 'Someone from the kink community', 'A stranger', 'More than one person at once']),
      many('sv-how', 'How did it happen?', ['Pressure until I gave in', 'Guilt or sulking', 'Threats', 'I was drunk', 'I was high', 'I was drugged', 'I was asleep or unconscious', 'Physical force', 'Being choked or hit', 'A weapon', 'They removed or refused a condom', 'I said yes to one thing and they did another', 'A safeword or limit was ignored', 'I couldn’t leave', 'Money, housing or a job depended on it', 'Pictures or video without my agreement']),
      many('sv-did', 'What did you do at the time?', ['Froze', 'Went somewhere else in my head', 'Went along, to get it over with', 'Fought', 'Said no', 'Couldn’t speak', 'Got away', 'Carried on seeing them afterwards']),
      many('sv-after', 'What happened afterwards?', ['I told someone who helped', 'I told someone who didn’t', 'I told no one', 'I reported it', 'I was blamed', 'I needed medical care', 'I started avoiding sex', 'I started having more sex than I wanted', 'It brought up something older']),
      t('sv-more', 'Anything you want known')
    ]
  },
  {
    title: 'What it does now',
    keep: true,
    apart: true,
    intro: [
      'The most useful part to share, even if you keep the rest to yourself. You can fill this in without saying where any of it comes from.',
      'If you mark a trigger here and share it, the results check it against what each of you said yes to.'
    ],
    note: ['A trigger is a cue the body learned to read as danger. It can fire during something wanted, with someone trusted, on the tenth time and not the first. That isn’t a sign that anyone has done something wrong, only that it’s time to stop and come back.'],
    items: [
      many('tg-body', 'Which of these set something off?', ['Being held down, or unable to move', 'Someone’s weight on me', 'Hands on my throat or neck', 'Something over my mouth', 'Being blindfolded, or the dark', 'Being touched while asleep', 'Being grabbed or approached from behind', 'Being hit or slapped', 'Having my hair pulled', 'Anal touch', 'Being washed or dressed by someone', 'A particular position', 'Being touched in one particular place']),
      many('tg-mind', 'And these?', ['Being ignored when I say no', 'Having no say', 'Being called names', 'Being told I’m good, or special', 'Titles like Daddy or Mommy', 'Being punished', 'Being asked to keep a secret', 'Being filmed or photographed', 'Being watched', 'Pressure to finish or perform', 'Shouting', 'Silence, or being ignored', 'Alcohol on someone’s breath', 'A smell, song or sound', 'A time of year, or an age']),
      t('tg-more', 'Any others? Be as specific as you can', 'A phrase, a tone, a piece of clothing, a kind of room.'),
      h('How it shows'),
      many('tg-look', 'What would your partner see?', ['I go quiet', 'I go still', 'My eyes unfocus', 'I get very agreeable', 'I laugh or joke', 'I shake', 'I cry', 'I get angry', 'I push away', 'I hold on too tight', 'My breathing changes', 'I seem fine. You wouldn’t know']),
      many('tg-feel', 'What is it like from inside?', ['Panic', 'Numb', 'Far away, or watching myself', 'Younger than I am', 'Back there', 'Ashamed', 'Disgusted', 'Trapped', 'Furious', 'Nothing at all, until later']),
      h('Patterns'),
      many('tg-pattern', 'Do you recognize any of these in yourself?', ['Saying yes when I mean no', 'Wanting sex to feel safe or wanted', 'Avoiding sex once I’m close to someone', 'Leaving my body during sex', 'Needing to be in control', 'Only relaxing when someone else is in control', 'Being drawn to people who hurt me', 'Testing people to see if they’ll leave', 'Looking after everyone but me', 'Drinking or using to get through sex', 'Nightmares or bad sleep', 'Hurting myself', 'Trouble trusting kindness', 'None of these']),
      one('tg-play', 'When play brushes against something old, how is it usually afterwards?', ['I feel steadier', 'Fine at first, and it hits me later', 'Worse, sometimes for days', 'I go numb', 'It’s never happened', 'I don’t know', 'I want play kept well away from it']),
      t('tg-never', 'Because of this, what must never happen, in play or out of it?'),
      h('What helps'),
      many('tg-help', 'In the moment', ['Stop everything', 'Say my name', 'Say where we are, and what day it is', 'Turn the lights on', 'Give me space', 'Hold me, if I say yes', 'Hold my hand and nothing else', 'Something cold', 'A blanket', 'Slow breathing together', 'Talk about something ordinary', 'Don’t ask questions', 'Don’t leave the room']),
      many('tg-worse', 'What makes it worse?', ['Being asked what’s wrong, again and again', 'Being touched without asking', 'Being told to calm down', 'You getting upset', 'You apologizing over and over', 'Being left alone', 'Carrying on as if nothing happened', 'Being asked for details', 'Being treated as fragile afterwards']),
      t('tg-after', 'What would you like the next day?')
    ]
  },
  {
    title: 'Last things',
    quote: ['This she can become only when she has the same rights as he, and is his equal in education and work.', 'Severin, cured, on how a woman could be a man’s companion. Venus in Furs'],
    items: [
      t('z-three', 'Three things you’d like to happen, in order'),
      t('z-one', 'One thing that must never happen'),
      t('z-ask', 'What do you wish your partner would ask you?'),
      t('z-turn', 'Which of these questions do you most want your partner’s answer to?'),
      one('z-when', 'When should we look at this again?', ['In a month', 'In three months', 'After the next time something changes', 'When I say so'])
    ]
  }
];

const SHORT = [
  {
    title: 'How things are',
    intro: ['Five minutes. Skip what doesn’t apply.'],
    legend: true,
    privacy: true,
    items: [
      s('q-still', 'This dynamic, as it is today'),
      one('q-body', 'How is your body?', ['Good', 'Tired', 'Sore', 'Unwell', 'Not sure']),
      one('q-head', 'How is your head?', ['Clear', 'Busy', 'Low', 'Anxious', 'Not sure']),
      one('q-close', 'How close do you feel to your partner?', ['Very', 'Mostly', 'A bit distant', 'Far away']),
      t('q-carry', 'What are you carrying from work or life that your partner should know about?'),
      h('Since last time'),
      one('q-line', 'Did anything cross a line, or come near one?', ['No', 'Near one', 'Yes', 'I’m still working that out']),
      one('q-word', 'Did you want to stop or slow down and not say so?', ['No', 'Once', 'More than once', 'I said so, and it worked', 'I said so, and it didn’t']),
      t('q-line-t', 'If so, what happened, and what do you need now?'),
      t('q-best', 'What was the best moment?'),
      t('q-after', 'How was the day after?')
    ]
  },
  {
    title: 'What next',
    items: [
      t('q-changed', 'Has any answer from the long one changed?', 'A yes that’s now a no counts the moment you know it, not when you send this.'),
      s('q-more', 'More intensity than last time'),
      s('q-pause', 'A pause, with no end date and no explanation'),
      s('q-soft', 'Something purely soft'),
      t('q-want', 'What would you like next?'),
      t('q-need', 'One thing your partner could do this week, outside bed')
    ]
  }
];

const FORMS = { full: { name: 'The long one', sections: FULL }, checkin: { name: 'Quick check-in', sections: SHORT } };

/* --------------------------------------------------------------------- tags */

// `heat` tags get a temperature. The rest only label the question.
const TAGS = {
  ds: { name: 'D/s', icon: '👑', heat: true, ids: 'role-scene role-standing role-tpe role-pet v-order c-permission c-wait c-wear c-task p-rules p-ritual p-speech p-correct l-o role-mix' },
  ms: { name: 'Ownership', icon: '🗝️', heat: true, ids: 'role-ms role-tpe b-collar c-use p-token p-paper p-service p-routine p-rules p-ritual k-strike k-missing p-outside p-end l-masoch l-o' },
  cnc: { name: 'CNC', icon: '🎭', heat: true, ids: 'x-resist x-over x-chase x-stranger x-captive x-surprise x-wake x-bargain x-word x-signal x-freeze x-before x-never' },
  cg: { name: 'DDlg and care', icon: '🎀', heat: true, ids: 'role-cg d-names d-title d-tend d-bed d-rules d-correct d-soft d-decide d-sex d-word d-carry p-routine' },
  pleasure: { name: 'Pleasure dom', icon: '✨', heat: true, ids: 'c-permission c-deny c-wait c-task v-praise v-order v-filth o-toys' },
  pain: { name: 'Pain and sensation', icon: '⚡', heat: true, ids: 'role-sm n-hand n-tool n-hair n-marks n-temp n-slap n-neck o-tears' },
  bond: { name: 'Restraint', icon: '⛓️', heat: true, ids: 'b-held b-cuffs b-blind b-gag b-collar x-over x-captive' },
  primal: { name: 'Primal', icon: '🐺', heat: true, ids: 'role-primal n-marks n-hair b-held x-chase x-over' },
  voice: { name: 'Voice', icon: '💋', heat: true, ids: 'v-praise v-order v-filth v-degrade role-called role-never d-names d-title' },
  page: { name: 'On the page', icon: '📖', heat: true, ids: 'l-sade l-masoch l-o l-laclos l-nin l-carter l-cleland l-read l-write l-act l-scene l-page' },
  safe: { name: 'Limits', ids: 'free-no free-look role-never k-strike p-outside p-end x-word x-signal x-freeze x-before x-never l-page z-one q-line q-word q-line-t q-pause q-changed b-body' },
  past: { name: 'History', ids: 'tr-depth tr-child tr-adult tr-help cs-any cs-family cs-who cs-tie cs-age cs-long cs-end cs-what cs-how cs-hurt cs-did cs-mixed cs-told cs-heard cs-now cs-believe cs-word cs-more sv-any sv-who sv-how sv-did sv-after sv-more tg-body tg-mind tg-more tg-look tg-feel tg-pattern tg-play tg-never tg-help tg-worse tg-after' },
  after: { name: 'Aftercare', ids: 'a-want a-not a-next a-two a-drop a-other q-after q-soft' },
  body: { name: 'Body', ids: 'gas brake gas-true brake-off gas-ask b-body q-body o-anal' }
};
// Triggers from "What it does now", and the questions that touch each one.
// Only ever used to raise a conversation: history has no temperature and is
// never compared.
const TRIGGERS = {
  'Being held down, or unable to move': 'b-held b-cuffs x-over', 'Someone’s weight on me': 'b-held x-over',
  'Hands on my throat or neck': 'n-neck b-collar', 'Something over my mouth': 'b-gag', 'Being blindfolded, or the dark': 'b-blind',
  'Being touched while asleep': 'x-wake', 'Being grabbed or approached from behind': 'x-surprise x-chase',
  'Being hit or slapped': 'n-hand n-tool n-slap', 'Having my hair pulled': 'n-hair', 'Anal touch': 'o-anal',
  'Being washed or dressed by someone': 'd-tend', 'Being ignored when I say no': 'x-resist', 'Having no say': 'role-tpe c-use',
  'Being called names': 'v-degrade', 'Being told I’m good, or special': 'v-praise d-names', 'Titles like Daddy or Mommy': 'd-title',
  'Being punished': 'p-correct d-correct', 'Being filmed or photographed': 'o-photo', 'Being watched': 'o-others'
};
// A's triggers that meet a yes: A's own, to having it done, or a partner's, to
// doing it.
function triggered(A, B) {
  const field = (q) => (q.kind === 's' ? 'v' : (yields(q) === 'a') === (A === B) ? 'a' : 'b');
  const marked = ['tg-body', 'tg-mind'].flatMap((id) => (A[id] && A[id].picks) || []);
  const byId = new Map(questions('full').map((q) => [q.id, q]));
  return marked.filter((m) => TRIGGERS[m]).map((m) => {
    const hits = TRIGGERS[m].split(' ').filter((id) => B[id] && B[id][field(byId.get(id))] >= 3);
    return hits.length ? '“' + m + '”: ' + hits.map((id) => byId.get(id).q).join(', ') : null;
  }).filter(Boolean);
}
// For comparing: one person's triggers against what the other said yes to.
function crossAlerts(A, B, nameA, nameB) {
  const hits = triggered(A, B);
  return hits.length ? [{ level: 'high', title: nameB + ' said yes to things that touch ' + nameA + '’s triggers', text: hits.join('. ') + '. Settle each one, out loud, before anything like it.' }] : [];
}

const tagKeys = {};
for (const [key, tag] of Object.entries(TAGS)) tag.ids.split(' ').forEach((id) => (tagKeys[id] = tagKeys[id] || []).push(key));
const tagNames = (id) => (tagKeys[id] || []).map((k) => TAGS[k].name);

/* ------------------------------------------------------------------- report */

const LEVELS = ['❄️ Frozen', '🧊 Chilly', '🌤️ Lukewarm', '🔥 Hot', '🌋 Blazing'];
const levelOf = (heat) => Math.min(4, Math.floor(heat * 5));
const LINE = ['Say what', 'YOU', 'want'];
const ICON = '🕯️';
const degrees = (heat) => Math.round(heat * 100) + '°';
const bare = (level) => LEVELS[level].replace(/^\S+ /, '');


// Which side of a two-sided question is the yielding one.
const yields = (q) => (q.sides && /leading|holding/.test(q.sides[0]) ? 'b' : 'a');

/* Things worth a conversation before anything else. These only read the chosen
   answers being sent, never anything kept back, and can't read written ones. */
function attention(form, A) {
  const out = [];
  const add = (level, title, text, flag) => out.push({ level, title, text, flag });
  const at = (id, f) => (A[id] && Number.isInteger(A[id][f]) ? A[id][f] : null);
  const yes = (id) => scales(A[id]).some((v) => v >= 3);
  const no = (id, f) => at(id, f) !== null && at(id, f) <= 1;
  const picked = (id, start) => !!(A[id] && (A[id].picks || []).some((p) => p.startsWith(start)));
  const wrote = (id) => !!(A[id] && A[id].text && A[id].text.trim());

  for (const q of questions(form)) {
    if (A[q.id] && A[q.id].flag) add('high', 'Flagged: ' + q.q, clip(A[q.id].note) || 'Marked as something to talk about.', true);
  }

  if (form === 'checkin') {
    if (picked('q-line', 'Yes')) add('high', 'Something crossed a line', 'Start here, before anything else. Nothing new until it has been talked through.');
    else if (picked('q-line', 'Near') || picked('q-line', 'I’m still')) add('high', 'Something came near a line, or might have', 'Ask what would help, and leave room for “I don’t know yet.”');
    if (picked('q-word', 'I said so, and it didn’t')) add('high', 'A stop was said and didn’t work', 'This comes before any other play. Work out what was missed and how it changes.');
    else if (picked('q-word', 'Once') || picked('q-word', 'More')) add('high', 'Wanted to stop, and didn’t say so', 'Check in more often, and make stopping easier to say.');
    if (no('q-still', 'v')) add('high', 'The dynamic as it stands is a no', 'Treat everything as paused until you’ve talked.');
    if (yes('q-pause')) add('high', 'Asking for a pause', 'No end date and no explanation needed.');
    if (yes('q-more') && (picked('q-line', 'Yes') || picked('q-line', 'Near'))) add('note', 'More intensity, but a line was crossed or close', 'Both can be true. Settle the line first.');
    if (picked('q-close', 'Far') || picked('q-head', 'Low') || picked('q-head', 'Anxious') || picked('q-body', 'Unwell')) add('note', 'Not a great week', 'Low, anxious, unwell or far away is in here. Care first.');
    return out;
  }

  const CNC = ['x-resist', 'x-over', 'x-chase', 'x-stranger', 'x-captive', 'x-surprise', 'x-wake', 'x-bargain'];
  const force = CNC.some(yes);
  const missing = [!wrote('x-word') && 'a stop word', !wrote('x-signal') && 'a signal for when words aren’t possible', !wrote('x-freeze') && 'how to spot freezing'].filter(Boolean);
  if (force && missing.length) add('high', 'Force play is a yes, with the setup unfinished', 'Not written here: ' + missing.join('; ') + '. Settle these before any scene.');
  const own = triggered(A, A);
  if (own.length) add('high', 'Yeses that touch a trigger', own.join('. ') + '. Both can be true. Say how you’d want it done, how you’d stop, and what helps, before trying it.');
  if (picked('tg-play', 'I want play kept') && CNC.some(yes)) add('high', 'Play kept well away from old hurt, and force play is a yes', 'Ask where the line runs between them.');
  if ((picked('tg-play', 'Worse') || picked('tg-play', 'I go numb') || picked('tg-play', 'Fine at first')) && CNC.some(yes)) add('high', 'Play that touches something old lands badly, and force play is a yes', 'Go slower than either of you thinks you need to. Plan the next two days as well as the night.');
  if (picked('tg-pattern', 'Saying yes when I mean no')) add('high', 'Sometimes says yes and means no', 'Ask twice, ask openly, and make no an easy answer. This applies to every yes in here.');
  if (picked('tg-pattern', 'Hurting myself')) add('high', 'Self-harm is part of the picture', 'Ask about it directly and kindly, and make sure there’s support beyond the two of you. In the US, call or text 988.');
  if (picked('tg-look', 'I seem fine')) add('high', 'Trouble may not show from outside', 'Waiting for a sign won’t work. Agree on check-ins with a real answer required.');
  if (picked('cs-now', 'Yes')) add('high', 'Someone who did this is still around', 'Ask what would make those times safer.');
  if (yes('role-tpe') && picked('role-where', 'Only in bed')) add('note', 'Total power exchange, but only in bed', 'Those pull in opposite directions. Ask what “total” means here.');
  if ((yes('role-tpe') || yes('role-ms')) && !picked('p-outside', 'Leaving')) add('high', 'Ownership is a yes, and leaving isn’t marked as off limits to it', 'Say it out loud: leaving is always each person’s own to decide.');
  if (yes('b-gag') && !wrote('x-signal')) add('note', 'A gag is a yes, with no wordless signal written', 'Choose one first.');
  if (yes('x-surprise') && picked('x-before', 'Agreed that same day')) add('note', 'Surprise, but agreed the same day', 'Agree the window that day, and keep the moment a surprise.');
  return out;
}

/* The whole result as plain data. The page draws it here, and the server draws
   the same data as the email, so what is previewed is what goes out. */
function buildReport(form, A, previous, date) {
  const line = questions(form).some((q) => q.apart && answered(A[q.id])) ? null : LINE;
  const qs = questions(form).filter((q) => answered(A[q.id]));
  const blocks = [];
  const heading = (text, sub) => blocks.push({ type: 'heading', text, sub });
  const label = FORMS[form].name + ', ' + when(date);
  const scaled = qs.filter((q) => (q.kind === 's' || q.kind === 's2') && scales(A[q.id]).length);
  const hot = scaled.filter((q) => (tagKeys[q.id] || []).some((k) => TAGS[k].heat));
  // A question is as warm as its warmer side: wanting only one side of
  // something is not half wanting it.
  const warmth = (q) => Math.max(...scales(A[q.id])) / 4;

  const themes = Object.entries(TAGS).filter(([, tag]) => tag.heat).map(([key, tag]) => {
    const mine = hot.filter((q) => tagKeys[q.id].includes(key));
    if (mine.length < 2) return null;
    const heat = mean(mine.map(warmth));
    const frozen = mine.filter((q) => warmth(q) === 0).length;
    return { icon: tag.icon, big: degrees(heat), label: tag.name, value: heat, tone: levelOf(heat), frozen, mine };
  }).filter(Boolean).sort((x, y) => y.value - x.value);

  if (form === 'checkin') {
    const v = A['q-still'] && A['q-still'].v;
    blocks.push({ type: 'hero', icon: ICON, line, kicker: label, title: Number.isInteger(v) ? SCALE[v][0] : 'Check-in', text: Number.isInteger(v) ? 'to this dynamic, as it is today.' : 'Here’s how things are.', level: Number.isInteger(v) ? v : null, levels: SCALE.map(([n]) => n) });
  } else if (hot.length) {
    const level = levelOf(mean(hot.map(warmth)));
    blocks.push({ type: 'hero', icon: ICON, line, kicker: label, title: 'Tonight’s forecast: ' + bare(level).toLowerCase(), text: 'Overall, across ' + hot.length + ' question' + (hot.length > 1 ? 's' : '') + '.', big: degrees(mean(hot.map(warmth))), level, levels: LEVELS });
  } else {
    blocks.push({ type: 'hero', icon: ICON, line, kicker: label, title: 'The answers so far', text: 'Not enough of the five-point questions for a forecast yet.', level: null });
  }

  const alerts = attention(form, A).sort((x, y) => (y.level === 'high') - (x.level === 'high'));
  if (alerts.length) {
    heading('Pay special attention', 'Worries, contradictions and anything flagged by hand. Written answers aren’t checked automatically, so read those yourself.');
    blocks.push({ type: 'alerts', items: alerts });
  }

  if (themes.length > 3) {
    heading('The favorites');
    blocks.push({ type: 'podium', items: themes.slice(0, 3).map(({ icon, big, label, tone }) => ({ icon, big, label, tone })) });
  }
  if (themes.length) {
    heading('Temperature by theme', '0° is all hard noes and 100° is all “Yes, please.” Each question counts by its warmer side. A warm theme can still hold hard noes, so those are counted beside it.');
    blocks.push({ type: 'meters', items: themes.map((x) => ({ icon: x.icon, big: x.big, label: x.label, value: x.value, tone: x.tone, caption: LEVELS[x.tone] + (x.frozen ? ', ' + x.frozen + ' hard no' + (x.frozen > 1 ? 'es' : '') : '') })) });
  }

  if (form === 'full' && scaled.length) {
    const counts = [0, 0, 0, 0, 0];
    scaled.forEach((q) => scales(A[q.id]).forEach((v) => counts[v]++));
    heading('How the answers fell');
    blocks.push({ type: 'stack', items: SCALE.map(([n], i) => ({ label: n, count: counts[i], tone: i })) });

    const lean = themes.map((x) => {
      const both = x.mine.filter((q) => q.kind === 's2' && Number.isInteger(A[q.id].a) && Number.isInteger(A[q.id].b));
      if (both.length < 2) return null;
      const y = (q) => A[q.id][yields(q)] / 4;
      const l = (q) => A[q.id][yields(q) === 'a' ? 'b' : 'a'] / 4;
      return { icon: x.icon, label: x.label, a: mean(both.map(y)), b: mean(both.map(l)) };
    }).filter(Boolean);
    if (lean.length) {
      heading('Which way it leans', 'Average warmth for each side, where both were answered.');
      blocks.push({ type: 'pairs', legend: ['Yielding or receiving', 'Leading or giving'], items: lean });
    }

    const collect = (want) => scaled.flatMap((q) => {
      const a = A[q.id];
      if (q.kind === 's') return a.v === want ? [{ text: q.q, first: a['first-v'] }] : [];
      const x = q.sides || ['Done to me', 'Done by me'];
      if (a.a === want && a.b === want) return [{ text: q.q + ' (both ways)', first: [a['first-a'], a['first-b']].filter(Boolean).join('; ') }];
      return ['a', 'b'].filter((f) => a[f] === want).map((f) => ({ text: q.q + ' (' + x[f === 'a' ? 0 : 1].toLowerCase() + ')', first: a['first-' + f] }));
    });
    const chips = (title, sub, want) => {
      const items = collect(want).map((c) => c.text + (c.first ? '. First: ' + c.first : ''));
      if (items.length) { heading(title, sub); blocks.push({ type: 'chips', tone: want, items: items.slice(0, 60) }); if (items.length > 60) blocks.push({ type: 'text', text: 'And ' + (items.length - 60) + ' more in the full answers.' }); }
    };
    chips('Yes, please', null, 4);
    chips('⏳ Not yet', 'And what has to come first, where it was said.', 2);
    chips('❄️ Off the table', 'Hard noes. Not to be raised again.', 0);
  }
  for (const [id, title, tone] of [['gas', '🏎️ Accelerator', 4], ['brake', '🛑 Brakes', 1]]) {
    if (A[id] && (A[id].picks || []).length) { heading(title); blocks.push({ type: 'chips', tone, items: A[id].picks }); }
  }

  let section = '';
  for (const q of qs) {
    if (q.section !== section) { section = q.section; heading(section); blocks.push({ type: 'rows', items: [] }); }
    const a = A[q.id];
    const lines = describe(q, a);
    const before = previous && answered(previous[q.id]) ? describe(q, previous[q.id]) : null;
    const was = before && JSON.stringify(before) !== JSON.stringify(lines) ? before.map((l) => l.text).join('; ') : '';
    blocks[blocks.length - 1].items.push({ q: q.q, tags: tagNames(q.id), lines, note: a.note || '', flag: !!a.flag, was });
  }
  blocks.push({ type: 'closing', text: 'A yes here is an invitation to plan, not consent to a particular night.' });
  return { title: 'Check-in', preheader: 'Your check-in is ready to read.', blocks };
}

const questions = (form) => E.questionsOf(FORMS, form);
const describe = (q, a) => E.describe(SCALE, q, a);

return {
  id: 'check-in', name: 'Check-in', icon: ICON,
  blurb: 'What each of you wants, doesn’t want, and might want later: roles, touch, control, being looked after, and what comes afterwards. Explicit, and includes kink. Has an optional, detailed trauma history, so triggers and patterns are known.',
  SCALE, FORMS, TAGS, LINE, ICON, guesses: [], attention, crossAlerts, buildReport
};
});
