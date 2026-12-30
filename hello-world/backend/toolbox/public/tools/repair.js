// repair.js: how two people come back together after a hurt.
// Loaded by the page and by the server. See ../engine.js for the shape.

(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('../engine'));
  else (root.TOOLS = root.TOOLS || {})['repair'] = make(root.ToolboxEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
'use strict';
const { mean, clip, scales, when, answered } = E;

const SCALE = [
  ['Hard no', 'Never, however bad or good the moment is.'],
  ['No?', 'No, with a question mark. Fine to talk about.'],
  ['Yes, but not yet', 'It can work once something else has happened first. You can say what.'],
  ['Yes, I’m willing', 'It isn’t my instinct, but I’d do it, or take it well.'],
  ['Yes, please', 'This works on me. Do it.']
];

// Question kinds
//   s: scale          s2: scale, asked from both ends (from you / from me)
//   one / many: pick from a list          t: free text
const s = (id, q, hint) => ({ id, kind: 's', q, hint });
const s2 = (id, q, hint) => ({ id, kind: 's2', q, hint });
const one = (id, q, opts, hint) => ({ id, kind: 'one', q, opts, hint });
const many = (id, q, opts, hint) => ({ id, kind: 'many', q, opts, hint });
const t = (id, q, hint) => ({ id, kind: 't', q, hint });
// Every pair of sides is [receiving, giving], so one person's first row can be
// compared with the other person's second.
const h = (title, sides) => ({ heading: title, sides });
const SAID = ['Hearing it', 'Saying it'];
const DONE = ['From you', 'From me'];

const FULL = [
  {
    title: 'Before you start',
    intro: [
      'Everyone who stays close hurts each other sometimes. This is about what we do next: how we stop, how we come back, what we say, and what we change.',
      'It’s written so either of us can answer it. “You” in an answer means the other one of us. Skip anything, and take as many sittings as you like.'
    ],
    legend: true,
    privacy: true,
    note: [
      'Much of the couples research here comes from straight, married, mostly American samples, and several of the best-known findings rest on small studies or on people rating made-up scenarios. Each section says which.',
      'We found no published study of how kinky couples repair after a scene or a dynamic goes wrong. The kink questions apply the wider research to it, along with what surveys of kinky people report. Treat them as informed questions, not findings.'
    ],
    items: [
      t('st-mean', 'How do you know something is actually repaired, and not just over?', 'What’s different in your body, or in how we are the next day?'),
      many('st-home', 'What did repair look like where you grew up?', ['Someone apologized', 'Everyone acted as if it hadn’t happened', 'Silence, for days', 'A gift or a favor', 'A joke', 'The kids did the smoothing over', 'Shouting, then warmth', 'It got talked through', 'It didn’t happen']),
      t('st-keep', 'What did you bring with you from that, and what did you swear you’d never do?'),
      t('st-good', 'A time someone repaired something with you really well. What did they do?')
    ]
  },
  {
    title: 'How we come apart',
    intro: ['Before the repair there’s a pattern, and it usually has two halves. One person moves toward the problem and the other moves away, and each move makes the other one stronger.'],
    note: [
      'Schrodt, Witt and Shimkowski’s 2014 meta-analysis of 74 studies (more than 14,000 people) linked demand/withdraw to worse relationship outcomes, r = .36, at about the same strength whichever partner did the demanding. It’s a correlation: distress also produces the pattern.',
      'In Emotionally Focused Therapy, naming this cycle and calming it comes before any work on a specific injury.'
    ],
    items: [
      one('ap-move', 'When something’s wrong between us, what do you tend to do first?', ['Move toward it, right now', 'Go quiet', 'Leave the room', 'Get very reasonable', 'Get sharp', 'Smooth it over', 'Say “I’m fine”', 'It depends on what it is']),
      one('ap-other', 'And what do you think I tend to do first?', ['Move toward it, right now', 'Go quiet', 'Leave the room', 'Get very reasonable', 'Get sharp', 'Smooth it over', 'Say “I’m fine”', 'It depends on what it is'], 'Answer about the other one of us.'),
      many('ap-under', 'Under that first move, what’s usually going on?', ['I’m scared of losing you', 'I feel accused', 'I feel stupid', 'I feel unimportant', 'I feel controlled', 'I feel like a burden', 'I’m ashamed', 'I’m overloaded', 'I’m trying not to make it worse', 'I’m angry, simply that']),
      t('ap-read', 'What do people get wrong about you when you’re upset?', 'For example: “When I go quiet I’m not punishing you. I’m finding the words.”'),
      many('ap-body', 'How does your body tell you you’re past the point of talking well?', ['Racing heart', 'Heat in the face', 'Tight chest or throat', 'Shaking', 'Tears I can’t stop', 'Going numb', 'Can’t find words', 'Can’t hear you', 'Wanting to run', 'Wanting to win']),
      t('ap-raw', 'Which subjects are already sore before anyone says a word?')
    ]
  },
  {
    title: 'Calling a pause',
    intro: ['A pause is a promise to come back. Without a time attached it feels, from the other side, like being left.'],
    note: [
      'The well-known advice to break for at least 20 minutes comes from the Gottmans’ lab and clinic. They describe interrupting arguing couples to read magazines for around half an hour, after which the conversation went better. We couldn’t find that experiment in a peer-reviewed paper, so treat 20 minutes as a sensible floor and not a measured threshold.',
      'What’s done with the break matters. Rehearsing the argument is not a break from it.'
    ],
    items: [
      t('pa-word', 'What word or signal means “I need a pause, and I’m coming back”?', 'Something you could manage when you can barely talk.'),
      one('pa-long', 'How long do you usually need?', ['20 minutes', 'An hour or so', 'A few hours', 'Until we’ve slept', 'It varies, but I’ll always say']),
      one('pa-back', 'Who starts it again?', ['Whoever called the pause', 'Whoever is calmer first', 'Whoever did the hurting', 'Always you', 'We set a time and both turn up']),
      many('pa-during', 'What helps you during a pause?', ['Being completely alone', 'You in the next room', 'One text saying we’re okay', 'No texts at all', 'Walking', 'A shower', 'Music', 'Writing it down', 'Food', 'Sleep', 'Being held without talking']),
      h('Would you want', DONE),
      s2('pa-anchor', 'One sentence before the pause: “I’m not leaving, I’m calming down”'),
      s2('pa-sleep', 'Going to bed with it unfinished, if we’ve set a time for tomorrow'),
      h('Borrowing from kink'),
      s('pa-safeword', 'Our safeword working in an argument too', 'It would stop the conversation as completely as it stops a scene.'),
      s('pa-separate', 'A different word for arguments, so the safeword stays only for play'),
      s('pa-yellow', '“Yellow” in ordinary conversation, for “slow down, I’m getting close”')
    ]
  },
  {
    title: 'The first few minutes',
    intro: ['A repair attempt is anything that stops things getting worse: a hand held out, a bad joke, “let me try that again.” They’re easy to miss, so it’s worth knowing each other’s.'],
    note: [
      'Gottman, Driver and Tabares (2015) coded how newlyweds tried to repair during recorded conflict. Repairs made early, in the first three minutes, worked best. Emotional ones (affection, humor, taking responsibility, understanding) did better than logic or problem-solving, and they suggest friendship is what makes a partner willing to accept one.',
      'Murphy, Janicki-Deverts and Cohen (2018) interviewed 404 adults nightly for two weeks. On days with a conflict, people who’d been hugged had a smaller dip in mood. That’s correlational, and it’s about welcome hugs. Touch while someone is still overwhelmed can land very differently.'
    ],
    items: [
      h('How would these land in the middle of it?', DONE),
      s2('fi-hand', 'A hand held out, without a word'),
      s2('fi-hold', 'Being pulled into a hug'),
      s2('fi-sit', 'Sitting down next to each other instead of opposite'),
      s2('fi-joke', 'A joke, at nobody’s expense'),
      s2('fi-silly', 'One of our private jokes or silly voices'),
      s2('fi-redo', '“Can I try that again?”'),
      s2('fi-part', 'Owning one small part of it straight away'),
      s2('fi-slow', 'A slower, quieter voice'),
      s2('fi-pet', 'A pet name'),
      s2('fi-food', 'Tea, water, food, a blanket'),
      s2('fi-note', 'A text or a note from the other room'),
      s2('fi-sex', 'Sex, before we’ve talked'),
      t('fi-mine', 'What does it look like when you’re trying to repair? What might I miss?'),
      t('fi-miss', 'What do I do that might be an attempt, but doesn’t feel like one to you?')
    ]
  },
  {
    title: 'The words',
    intro: [
      'What we say, and what we don’t. Mark each phrase twice: how it is to hear it, and whether you’d say it. The results turn this into a phrasebook.',
      'There are no right answers here. A sentence from a textbook can still make you want to throw a plate.'
    ],
    note: [
      'Rogers, Howieson and Neame (2018) had 253 students rate opening lines for a disagreement. Lines that used “I” and also recognized the other person’s view (“I understand why you might feel that way, but I feel this way”) were judged least likely to cause defensiveness. These were ratings of written lines, not real fights. Korobov’s study of couples’ actual arguments found that I-statements often got deflected anyway.',
      'Overall and McNulty’s 2017 review argues against gentleness as a universal rule. Being direct helps when the problem is serious and the other person can change it, and does harm when the problem is minor or they’re too insecure or depressed to respond. Warmth that glosses over a serious problem can leave it in place. Hinting doesn’t work for much.'
    ],
    items: [
      h('Opening it', SAID),
      s2('w-something', '“Something’s bothering me. Is now okay?”'),
      s2('w-story', '“The story I’m telling myself is…”'),
      s2('w-felt', '“When that happened, I felt…”'),
      s2('w-talk', '“We need to talk.”'),
      h('Taking it in', SAID),
      s2('w-hear', '“I hear you.”'),
      s2('w-sense', '“That makes sense.”'),
      s2('w-more', '“Tell me more.”'),
      s2('w-back', '“Let me say it back, and tell me what I’ve missed.”'),
      s2('w-fix', '“Do you want help, or do you want me to listen?”'),
      h('Owning it', SAID),
      s2('w-did', '“I did that, and it hurt you.”'),
      s2('w-sorry', '“I’m sorry.” Nothing after it'),
      s2('w-mean', '“I didn’t mean to.”'),
      s2('w-forgive', '“Can you forgive me?”'),
      s2('w-need', '“What do you need from me?”'),
      h('Staying', SAID),
      s2('w-us', '“You and me against the problem.”'),
      s2('w-love', '“I love you, and I’m angry.”'),
      s2('w-going', '“I’m not going anywhere.”', 'Leave this at no if it feels like pressure, or a promise you’d rather not make.'),
      h('Usual suspects', SAID),
      s2('w-calm', '“Calm down.”'),
      s2('w-always', '“You always…” or “You never…”'),
      s2('w-but', '“I’m sorry, but…” or “I’m sorry if…”'),
      s2('w-fine', '“It’s fine.” When it isn’t'),
      s2('w-sensitive', '“You’re overreacting.”'),
      s2('w-ex', 'Comparing me with an ex, or with my family'),
      s2('w-swear', 'Swearing, not at each other'),
      s2('w-leave', 'Bringing up breaking up, in the heat of it'),
      h('Borrowed words', SAID),
      s2('w-clinic', 'Therapy words at home: “dysregulated,” “projecting,” “attachment style”'),
      s2('w-boundary', '“That’s a boundary.”', 'A boundary says what I’ll do. A rule says what you’ll do. It helps to know which one is being said.'),
      h('Our own words, during a real disagreement', SAID),
      s2('w-title', 'Titles, such as Daddy, Sir or Ma’am'),
      s2('w-good', '“Good girl,” or its equivalent'),
      s2('w-name', 'My real name, used on purpose'),
      s2('w-role', '“I’m talking to you as me, not as your Dom.”', 'Or as your sub, or whatever the role is.'),
      s2('w-color', '“What’s your color?”'),
      s2('w-safe', '“You could have safeworded.”', 'Said afterwards, about something that hurt.'),
      s2('w-agreed', '“You agreed to this.”'),
      s2('w-brat', 'Calling a real complaint “bratting” or “topping from the bottom”'),
      h('In your own words'),
      t('w-best', 'One sentence that would reach you nearly every time'),
      t('w-worst', 'Any other words or names that must never be used in anger', 'Including ones that are welcome in a scene.'),
      t('w-tone', 'What about tone, volume, eye contact, standing or sitting?')
    ]
  },
  {
    title: 'A good apology',
    intro: ['People apologize in the way they’d want to be apologized to, which is how a sincere one can miss completely.'],
    note: [
      'Lewicki, Polin and Lount (2016) tested six parts of an apology with 755 people: regret, explanation, taking responsibility, a promise to change, an offer of repair, and asking for forgiveness. More parts worked better. Taking responsibility mattered most, then the offer of repair. Asking for forgiveness mattered least. The apologies were written, and the setting was a job applicant’s mistake, so it’s a starting point for couples and no more.',
      'Luchies, Finkel, McNulty and Kumashiro (2010) found that forgiving raised self-respect when the other person had made amends, and lowered it when they hadn’t. Forgiveness isn’t automatically good for the person doing it.'
    ],
    items: [
      many('so-parts', 'What has to be in an apology for you to believe it?', ['That you’re sorry it hurt', 'What went wrong, explained', '“That was my fault,” plainly', 'What you’ll do differently', 'An offer to put it right', 'Asking me to forgive you', 'That you understand why it hurt'], 'Pick only the ones it doesn’t work without.'),
      one('so-why', 'When do you want the explanation?', ['First, so I understand', 'After you’ve owned it', 'Only if I ask', 'Never, it sounds like an excuse']),
      many('so-how', 'How do you like it delivered?', ['Face to face', 'In writing', 'While being held', 'Soon, even if clumsy', 'Later, once it’s thought through', 'In private', 'With something done, not only said']),
      t('so-hard', 'What makes it hard for you to apologize?'),
      one('so-forgive', 'How does forgiving work for you?', ['Quickly, and then it’s gone', 'Slowly, in pieces', 'I say it before I feel it', 'I need to see the change first', 'I can move on without forgiving', 'I don’t know']),
      t('so-proof', 'What would show you, over time, that something had changed?'),
      s('so-again', 'Being allowed to bring it up again after it’s been forgiven')
    ]
  },
  {
    title: 'When there’s a dynamic',
    intro: [
      'Agreed power doesn’t stop at the edge of a disagreement by itself. If one of us usually leads, who leads the repair? If one of us usually yields, how do they say “you hurt me” and have it count?',
      'These are about real hurts, not the kind that’s part of the game.'
    ],
    note: [
      'Pitagora (2016) describes abuse disguised as a consensual D/s relationship as its own form of partner violence. The markers are a lack of pleasure, and fear or discomfort that lasts beyond the encounter, and it can run in either direction between the roles. Dunkley and Brotto’s 2019 review puts mutual, informed, withdrawable consent at the center of telling kink and abuse apart.',
      'That sets a limit on this whole form. Repair skills assume both people can say no and be safe afterwards. Where one can’t, better repair can keep somebody somewhere they should leave.'
    ],
    items: [
      one('dy-pause', 'When something is really wrong between us, what happens to the dynamic?', ['It stops at once, until we both say it’s back', 'It softens, but it’s still there', 'It stays, it’s how I feel safe', 'It depends, so ask me', 'We don’t have one, or not yet']),
      one('dy-signal', 'How do we show we’ve stepped out of it?', ['Real names', 'Collar or token off', 'A set phrase', 'Moving to a particular place', 'Sitting at the same height', 'Just saying so']),
      s('dy-raise', 'Either of us raising a real problem at any time, with no permission needed and no penalty for tone'),
      s('dy-lead', 'The one who leads being the first to apologize, when it was theirs'),
      s('dy-inrole', 'An apology made in role', 'From either role.'),
      s('dy-kneel', 'Kneeling, or another physical ritual, as part of a real apology'),
      s('dy-comfort', 'The dynamic itself as comfort, once we’ve talked', 'Being told what to do next, being tucked in, being in charge of something again.'),
      h('Punishment and real hurt'),
      s('dy-punish', 'Agreed punishment for a broken rule of the dynamic'),
      s('dy-punish-real', 'Punishment for a real hurt between us', 'The danger is that it settles a debt without anything being understood.'),
      s('dy-guilt', 'Asking for a punishment because I feel guilty', 'Worth a conversation first: is it for release, or to avoid talking?'),
      s('dy-angry', 'Any impact, restraint or degradation while either of us is actually angry'),
      many('dy-never', 'Which of these should never be used as a consequence?', ['Silence', 'Withholding aftercare', 'Withholding affection', 'Taking back a collar', 'Sex, or refusing it', 'Humiliation', 'Telling other people', 'Anything about money', 'Threatening to leave', 'Going back over old mistakes']),
      h('The other direction'),
      t('dy-topcare', 'When the one who leads is the one who’s hurt, or got it wrong, what do they need?', 'Guilt, drop and shame reach that side too.'),
      t('dy-collar', 'What would taking off or giving back a collar mean? How do we stop it being used in anger?'),
      s('dy-makeup', 'A scene as part of making up, after the talking is done')
    ]
  },
  {
    title: 'When a scene goes wrong',
    intro: [
      'A missed safeword, a limit crossed, a freeze nobody spotted, something old turning up uninvited, or a yes that felt different the next morning. Decide now what we do, so nobody has to design it that night.',
      'Two things can be true: nobody meant harm, and harm was done.'
    ],
    note: [
      'NCSF’s 2014 survey had 4,598 respondents and was self-selected. Of those who said why a limit or safeword was violated, 33% said they’d been manipulated or coerced and 26% said a predator had attacked them. Nearly a third put it down to accident, miscommunication or lack of skill.',
      'The survey also asked people who had violated someone’s limits why it happened. Only 97 answered. One in three called it a misunderstanding or miscommunication, about twice the rate among those it had happened to, and nobody called themselves a predator. The person who crossed the line is a poor judge of how it was crossed. That’s why the questions here ask for the impact first and the explanation later.',
      'On aftercare there’s still very little research. One undergraduate thesis interviewed 11 practitioners, and most rated it important.'
    ],
    items: [
      h('That night'),
      many('sc-first', 'If I use the safeword because something is really wrong, what do you do first?', ['Stop everything and untie me', 'Ask one simple question', 'Don’t ask questions yet', 'Hold me', 'Don’t touch me until I say', 'Water and a blanket', 'Turn the lights on', 'Tell me I did the right thing', 'Use my real name', 'Stay, but give me space']),
      t('sc-notsay', 'What should nobody say in that first hour?'),
      s('sc-credit', 'Thanking whoever used the safeword, every time, whatever the reason'),
      h('The next few days'),
      one('sc-when', 'When should we talk about what happened?', ['The same night, briefly', 'The next day', 'Within two or three days', 'When the one who was hurt says so', 'More than once, as it settles']),
      one('sc-order', 'Who talks first?', ['Whoever was hurt', 'Whoever did it, to own it', 'We each write it down, then swap', 'Whoever is ready']),
      s('sc-impact', 'Hearing the whole impact before anyone explains what they meant'),
      s('sc-later', 'Saying “I agreed to it, but it’s sitting badly,” days later, and having that taken seriously'),
      s('sc-both', 'The one who was leading saying how it was for them, in a separate conversation'),
      h('Before we play again'),
      many('sc-stop', 'What stops in the meantime?', ['Everything', 'That activity', 'Anything with force in it', 'Anything with restraint', 'Power exchange, but not sex', 'Nothing, unless I say so', 'We decide each time']),
      many('sc-return', 'What has to be true before that activity comes back?', ['I bring it up, not you', 'We both know what went wrong', 'Something specific has changed', 'We’ve done a gentler version', 'A set amount of time has passed', 'We’ve agreed it in writing', 'It might never come back, and that’s fine']),
      t('sc-freeze', 'If I froze and you didn’t see it, what would I need from you afterwards?'),
      one('sc-tell', 'Can either of us talk to someone outside about it?', ['Yes, always, without asking', 'Yes, a therapist or kink-aware professional', 'Yes, one friend we’ve agreed on', 'Yes, but tell me you’re going to', 'I’d want to talk about this'], 'Needing permission to get help is a warning sign in any relationship.'),
      t('sc-end', 'What could happen in a scene that repair wouldn’t fix?')
    ]
  },
  {
    title: 'Rituals',
    intro: ['A ritual is a small thing done the same way on purpose. It saves you from having to work out how to begin when beginning is the hard part.'],
    note: [
      'Garcia-Rada, Sezer and Norton (2019) ran four studies. Couples with shared rituals reported more satisfaction and commitment, but only when both people saw the thing as a ritual. The same Friday dinner was a ritual to some couples and a routine to others.',
      'A 2020 study of couples heading for marriage found that rituals no longer predicted commitment once satisfaction and investment were taken into account. So rituals may be partly a sign of a good relationship and not its cause. Choose ones you’d like anyway.'
    ],
    items: [
      h('Keeping things mended'),
      s('ri-weekly', 'A weekly check-in: something good, something hard, one request'),
      s('ri-daily', 'A few minutes each day with phones away'),
      s('ri-hello', 'A proper hello and goodbye'),
      s('ri-thanks', 'Saying one specific thing we noticed and liked'),
      s('ri-state', 'A regular look at the dynamic itself, out of role'),
      h('Coming back together'),
      s('ri-place', 'A particular spot where we only make up, never argue'),
      s('ri-object', 'An object either of us can put out to say “I’m ready”'),
      s('ri-letter', 'Letters: one each, read in silence, then talk'),
      s('ri-wash', 'Washing each other’s hands or hair, or a bath'),
      s('ri-walk', 'A walk, side by side'),
      s('ri-outsider', 'Writing the fight down as a kind stranger would tell it', 'Finkel and colleagues (2013) had 60 of 120 married couples do this for seven minutes, three times in a year. Their satisfaction stopped declining, while the other couples’ kept falling.'),
      h('With the dynamic in it'),
      s('ri-recollar', 'Putting the collar or token back on, as the last step', 'Only when both of us want it back.'),
      s('ri-vow', 'Saying our agreement again, out loud'),
      s('ri-hair', 'Quiet service or care: brushing hair, making tea, sitting at someone’s feet'),
      s('ri-close', 'A phrase that means “this one is finished”'),
      h('Making it ours'),
      t('ri-have', 'What do we already do that’s a ritual to you, even if I haven’t noticed?'),
      t('ri-invent', 'Invent one. How does it start, what happens, how do we know it’s over?'),
      t('ri-hollow', 'What would make a ritual feel hollow, or like a trick to skip the talking?')
    ]
  },
  {
    title: 'Agreements',
    intro: ['“I’ll try to be better” can’t be kept or broken. “When you say yellow, I’ll stop talking and sit down” can.'],
    note: [
      'Gollwitzer and Sheeran’s 2006 meta-analysis of 94 studies found that if-then plans (“when X happens, I’ll do Y”) improved follow-through by a medium to large amount, d = .65. Those were mostly people’s own goals, not couples’ promises.',
      'Later reviews find smaller effects in some areas, and plans help most when the person actually wants the goal. An agreement made to end a fight is a weak one.'
    ],
    items: [
      many('ag-floor', 'Things neither of us does, however angry', ['Threaten to leave', 'Name-calling', 'Block a doorway', 'Throw or break things', 'Drive', 'Drink through it', 'Use something told in confidence', 'Bring up someone’s work', 'Argue by text', 'Post or tell friends in the moment', 'Touch without asking', 'Walk out without a word']),
      t('ag-you', 'One if-then you’d like from me', '“When ___ happens, you’ll ___.”'),
      t('ag-me', 'One if-then you’re offering', '“When ___ happens, I’ll ___.” Make it something you could do on your worst day.'),
      one('ag-form', 'How should we keep our agreements?', ['Written down, both signed', 'Written down, informally', 'Spoken is enough', 'Part of our D/s contract', 'Separate from any D/s contract']),
      one('ag-change', 'Who can change one?', ['Either of us, by asking for a talk', 'Only both together', 'Either can end one alone, both to add one'], 'Either way, consent to anything physical can be withdrawn by one person, at once.'),
      t('ag-broken', 'What happens when one of us breaks an agreement?', 'The first time, and the third.'),
      one('ag-review', 'When do we look at them again?', ['Every month', 'Every three months', 'After any big rupture', 'On a date that means something to us']),
      one('ag-help', 'When would we get outside help?', ['The same fight three times', 'If either of us asks, once', 'If we can’t talk for a week', 'Before we need it', 'I’d rather not']),
      t('ag-end', 'What’s past repair for you?', 'Knowing it isn’t a threat. It just shouldn’t come as a surprise.')
    ]
  },
  {
    title: 'Something old',
    keep: true,
    intro: [
      'Sometimes a small fight is about an older one. If there’s something between us, or from before us, that never got properly repaired, this is a place to set it down.',
      'This section starts out kept to yourself. Share an answer only if you want to.'
    ],
    note: [
      'This follows the Attachment Injury Resolution Model from Emotionally Focused Therapy. Roughly: the hurt person describes the moment and what it meant; the other stays present and starts to see why it mattered; the hurt gets said more fully; the other takes responsibility with real remorse; the hurt person asks for what they needed then; and this time they get it.',
      'In Makinen and Johnson (2006), 24 couples had about 13 sessions and 15 were rated resolved. The gains held in the 12 couples followed up at three years. Couples who didn’t resolve were more likely to have several injuries. There’s no shame in doing this one with a therapist in the room.'
    ],
    items: [
      t('ol-what', 'What’s the moment you keep coming back to?'),
      t('ol-meant', 'What did it seem to say about you, or about us?'),
      t('ol-needed', 'What did you need right then that you didn’t get?'),
      t('ol-now', 'If you could have that now, what would it look like?'),
      t('ol-mine', 'Is there something you did that you’ve never properly owned to me?'),
      one('ol-how', 'What should happen with this one?', ['Leave it with me', 'I’d like you to read it, not reply', 'I’d like to talk about it', 'With a therapist', 'I’ve made my peace with it'])
    ]
  },
  {
    title: 'Last things',
    items: [
      t('z-three', 'The three things from all this that matter most'),
      t('z-first', 'What should we try first?'),
      t('z-good', 'What are we already good at, when it goes wrong?'),
      t('z-ask', 'What did this form not ask?'),
      one('z-when', 'When shall we sit down with both sets of answers?', ['This week', 'This month', 'You pick, I’ll be there', 'After the next time we need it'])
    ]
  }
];

const AFTER = [
  {
    title: 'What happened',
    intro: [
      'For after something specific. Wait until you’re both calm enough to be curious. It works best if we each fill one in and then swap.',
      'If you’re frightened of how your answers will be received, don’t send this. Talk to someone you trust instead.'
    ],
    legend: true,
    privacy: true,
    items: [
      one('q-kind', 'What was it?', ['An argument', 'Something in a scene', 'Something in the dynamic', 'Something said', 'Something not done', 'An agreement broken', 'I’m not sure yet']),
      one('q-ready', 'Where are you with it now?', ['Ready to talk', 'Ready to listen, not talk', 'Ready to write, not talk', 'Not ready, but I will be', 'I need help with this one']),
      t('q-facts', 'What happened, as a camera would have seen it?', 'No motives yet, only what was said and done.'),
      t('q-felt', 'What did you feel?', 'Feelings, not verdicts. “Humiliated” is one. “Like you don’t care” is a guess about me.'),
      t('q-story', 'What did you tell yourself it meant?'),
      t('q-old', 'Did it touch something older?')
    ]
  },
  {
    title: 'If it was in play',
    intro: ['Skip this if it wasn’t.'],
    items: [
      one('q-line', 'Was a line crossed?', ['No', 'Came near one', 'Yes, one we’d agreed', 'Yes, one I hadn’t known I had', 'I’m still working that out']),
      one('q-stop', 'Did you want it to stop?', ['No', 'Yes, I said so, and it stopped', 'Yes, I said so, and it didn’t', 'Yes, and I couldn’t say it', 'I realized afterwards']),
      many('q-off', 'What’s off the table for now?', ['Everything', 'That activity', 'Anything with force in it', 'Restraint', 'Roles and titles', 'Nothing']),
      t('q-check', 'Is anything hurting, or does anything need a doctor?')
    ]
  },
  {
    title: 'Both sides',
    items: [
      t('q-mine', 'What was your part in it?', 'If it was a line crossed against you, the answer can be “none.”'),
      t('q-yours', 'What do you think it was like to be me in that?'),
      t('q-kind-eye', 'How would someone who cares about us both describe it?')
    ]
  },
  {
    title: 'Mending it',
    items: [
      many('q-need', 'What do you need most?', ['To be understood first', 'An apology', 'An explanation', 'Something to change', 'To be held', 'Time', 'Reassurance about us', 'To know you’re all right', 'To apologize to you']),
      t('q-hear', 'What’s the sentence you’d most like to hear?'),
      t('q-not', 'And the one you’re dreading?'),
      s('q-touch', 'Touch, right now'),
      s('q-dynamic', 'The dynamic, right now'),
      s('q-scene', 'A scene, in the next few days'),
      t('q-offer', 'What are you offering to do differently?', '“When ___ happens, I’ll ___.”'),
      t('q-want', 'What are you asking me to do differently?', 'One thing, small enough to happen this week.'),
      one('q-done', 'Is it repaired?', ['Yes', 'Mostly', 'Not yet', 'We need to come back to it', 'This one needs outside help'])
    ]
  }
];

const FORMS = { full: { name: 'The long one', sections: FULL }, after: { name: 'After something happens', sections: AFTER } };

/* --------------------------------------------------------------------- tags */

// `heat` tags get a bar in the results. The rest only label the question.
const TAGS = {
  touch: { name: 'Touch', icon: '🤲', heat: true, ids: 'fi-hand fi-hold fi-sit fi-sex ri-wash ri-hair ri-hello q-touch' },
  light: { name: 'Lightness', icon: '🙃', heat: true, ids: 'fi-joke fi-silly fi-pet fi-redo' },
  care: { name: 'Practical care', icon: '🍵', heat: true, ids: 'fi-food fi-slow fi-note pa-anchor ri-hair ri-thanks sc-credit' },
  space: { name: 'Time and space', icon: '🌙', heat: true, ids: 'pa-anchor pa-sleep pa-safeword pa-separate pa-yellow fi-note ri-letter ri-object' },
  listen: { name: 'Being heard', icon: '👂', heat: true, ids: 'w-hear w-sense w-more w-back w-fix sc-impact sc-later sc-both' },
  own: { name: 'Owning it', icon: '⚖️', heat: true, ids: 'fi-part w-did w-sorry w-need so-again dy-lead sc-impact' },
  ritual: { name: 'Ritual', icon: '🕯️', heat: true, ids: 'ri-weekly ri-daily ri-hello ri-thanks ri-state ri-place ri-object ri-letter ri-wash ri-walk ri-outsider ri-recollar ri-vow ri-hair ri-close dy-kneel' },
  role: { name: 'Repair inside the dynamic', icon: '🗝️', heat: true, ids: 'dy-inrole dy-kneel dy-comfort dy-makeup ri-recollar ri-vow w-title w-good q-dynamic q-scene' },
  words: { name: 'Words', ids: FULL.find((x) => x.title === 'The words').items.filter((x) => x.id).map((x) => x.id).join(' ') + ' sc-notsay q-hear q-not' },
  kink: { name: 'Kink', ids: 'pa-safeword pa-separate pa-yellow dy-pause dy-signal dy-raise dy-lead dy-inrole dy-comfort dy-punish dy-punish-real dy-guilt dy-angry dy-never dy-topcare dy-collar dy-makeup sc-first sc-credit sc-stop sc-return sc-freeze w-title w-good w-role w-color w-safe w-agreed w-brat ri-recollar ri-vow ri-state q-line q-stop q-off q-dynamic q-scene' },
  safe: { name: 'Limits', ids: 'pa-word dy-raise dy-angry dy-never sc-first sc-stop sc-return sc-tell sc-end ag-floor ag-end w-worst w-leave q-line q-stop q-off q-check' },
  agree: { name: 'Agreements', ids: 'pa-word pa-long pa-back ag-floor ag-you ag-me ag-form ag-change ag-broken ag-review ag-help q-offer q-want' }
};
const tagKeys = {};
for (const [key, tag] of Object.entries(TAGS)) tag.ids.split(' ').forEach((id) => (tagKeys[id] = tagKeys[id] || []).push(key));
const tagNames = (id) => (tagKeys[id] || []).map((k) => TAGS[k].name);

/* ------------------------------------------------------------------- report */

const LEVELS = ['Closed', 'Guarded', 'It depends', 'Open', 'Wide open'];
const levelOf = (v) => Math.min(4, Math.floor(v * 5));
const LINE = ['The mending is', 'OURS', 'to do'];
const ICON = '🧵';
const percent = (v) => Math.round(v * 100) + '%';
const isWord = (q) => q.id.startsWith('w-');

/* Things worth a conversation before anything else. These only read the chosen
   answers being sent, never anything kept back, and can't read written ones. */
function attention(form, A) {
  const out = [];
  const add = (level, title, text, flag) => out.push({ level, title, text, flag });
  const yes = (id, f = 'v') => !!A[id] && A[id][f] >= 3;
  const no = (id, f = 'v') => !!A[id] && Number.isInteger(A[id][f]) && A[id][f] <= 1;
  const picked = (id, start) => !!(A[id] && (A[id].picks || []).some((p) => p.startsWith(start)));
  const wrote = (id) => !!(A[id] && A[id].text && A[id].text.trim());

  for (const q of questions(form)) {
    if (A[q.id] && A[q.id].flag) add('high', 'Flagged: ' + q.q, clip(A[q.id].note) || 'Marked as something to talk about.', true);
  }

  if (form === 'after') {
    if (picked('q-stop', 'Yes, I said so, and it didn’t')) add('high', 'A stop was said and didn’t work', 'Nothing else comes before this. No play of any kind until it’s understood. Hear the impact before explaining anything.');
    if (picked('q-stop', 'Yes, and I couldn’t')) add('high', 'Wanted it to stop, and couldn’t say so', 'That’s not a failure to safeword. Ask what it looked like from inside, and what would make stopping easier.');
    if (picked('q-stop', 'I realized')) add('high', 'Realized afterwards that it should have stopped', 'It counts just as much for being noticed late.');
    if (picked('q-line', 'Yes')) add('high', 'A line was crossed', 'Hear it all the way through first. What was meant can come later.');
    else if (picked('q-line', 'Came') || picked('q-line', 'I’m still')) add('high', 'A line was close, or might have been crossed', 'Leave room for “I don’t know yet.”');
    if (wrote('q-check')) add('high', 'Something was written about pain or needing a doctor', 'Read that answer first.');
    if (picked('q-off', 'Everything')) add('high', 'Everything is off the table for now', 'No end date is needed.');
    if ((picked('q-line', 'Yes') || picked('q-stop', 'Yes')) && yes('q-scene')) add('note', 'A line or a stop, and also a yes to a scene soon', 'Both can be true. Talk first, and check the scene isn’t standing in for the talk.');
    if (picked('q-ready', 'Not ready')) add('note', 'Not ready to talk yet', 'Agree when to ask again, then leave it until then.');
    if (picked('q-ready', 'I need help') || picked('q-done', 'This one')) add('high', 'Asking for outside help with this one', 'That’s a yes to act on, not to debate.');
    return out;
  }

  if (no('dy-raise')) add('high', 'Raising a real problem freely was answered no', 'Everything else here depends on this one. Ask why before anything else.');
  if (yes('dy-angry')) add('high', 'Impact, restraint or degradation while actually angry is a yes', 'Judgment and safewords are both weakest then. Settle this before any scene.');
  if (yes('dy-punish-real')) add('high', 'Punishment for a real hurt is a yes', 'Ask what it would settle, and what would still need saying afterwards.');
  if (yes('dy-guilt')) add('note', 'Asking for punishment out of guilt is a yes', 'Agree to talk first, every time.');
  if (yes('pa-safeword') && yes('pa-separate')) add('note', 'The safeword in arguments, and also a separate word', 'Pick one, so nobody has to remember which rule applies.');
  if (yes('fi-sex', 'a') || yes('fi-sex', 'b')) add('note', 'Sex before talking is a yes', 'It can bring you close, or it can close the subject. Ask how you’d tell.');
  if (yes('w-safe', 'b') || yes('w-agreed', 'b')) add('high', 'Willing to say “you could have safeworded” or “you agreed to this”', 'People freeze, and agreeing beforehand doesn’t cancel being hurt. Talk about what those lines are for.');
  if (yes('w-leave', 'b')) add('high', 'Willing to bring up breaking up in the heat of it', 'Ask whether it’s meant, or a way of saying how bad it feels.');
  if (yes('w-brat', 'b')) add('note', 'Willing to call a real complaint bratting', 'Decide how a real one gets told apart.');
  if (picked('dy-pause', 'It stops') && (yes('w-title', 'a') || yes('w-good', 'a'))) add('note', 'The dynamic stops when it’s serious, but titles or praise are still welcome', 'Ask whether those are comfort, or part of the role.');
  if (picked('dy-pause', 'It stays') && !yes('dy-raise')) add('note', 'The dynamic stays during a real problem', 'Agree how either of you can disagree inside it.');
  if (picked('sc-first', 'Hold me') && picked('sc-first', 'Don’t touch')) add('note', 'Both “hold me” and “don’t touch me until I say” after a safeword', 'Choose what happens by default.');
  if (picked('sc-tell', 'I’d want')) add('note', 'Unsure about either of you talking to someone outside', 'Both of you need somewhere to take this.');
  if (!wrote('pa-word') && Object.keys(A).length > 25) add('note', 'No word or signal for a pause yet', 'It’s the easiest agreement to make, so start there.');
  if (picked('ol-how', 'I’d like')) add('high', 'Something old was shared', 'Read that section slowly. If it says to read and not reply, do exactly that.');
  return out;
}

/* The whole result as plain data. The page draws it here, and the server draws
   the same data as the email, so what is previewed is what goes out. */
function buildReport(form, A, previous, date) {
  const qs = questions(form).filter((q) => answered(A[q.id]));
  const blocks = [];
  const heading = (text, sub) => blocks.push({ type: 'heading', text, sub });
  const label = FORMS[form].name + ', ' + when(date);
  const scaled = qs.filter((q) => (q.kind === 's' || q.kind === 's2') && scales(A[q.id]).length);
  const picks = (id) => (A[id] && A[id].picks) || [];
  const words = (id) => (A[id] && A[id].text ? A[id].text.trim() : '');

  const themes = Object.entries(TAGS).filter(([, tag]) => tag.heat).map(([key, tag]) => {
    const mine = scaled.filter((q) => (tagKeys[q.id] || []).includes(key));
    if (mine.length < 2) return null;
    const value = mean(mine.flatMap((q) => scales(A[q.id]))) / 4;
    const never = mine.filter((q) => scales(A[q.id]).includes(0)).length;
    return { icon: tag.icon, big: percent(value), label: tag.name, value, tone: levelOf(value), never };
  }).filter(Boolean).sort((x, y) => y.value - x.value);

  if (form === 'after') {
    const state = picks('q-done')[0] || picks('q-ready')[0];
    const what = picks('q-kind')[0];
    const level = { Yes: 4, Mostly: 3, 'Not yet': 1, 'We need to come back to it': 2 }[picks('q-done')[0]];
    blocks.push({ type: 'hero', icon: ICON, line: LINE, kicker: label, title: what || 'After something happened', text: state ? (picks('q-done')[0] ? 'Repaired? ' : 'Right now: ') + state : 'Read it once before answering.', level: level === undefined ? null : level, levels: ['Raw', 'Not yet', 'Coming back to it', 'Mostly', 'Repaired'] });
  } else {
    blocks.push({ type: 'hero', icon: ICON, line: LINE, kicker: label, title: themes.length ? 'Start with ' + themes[0].label.toLowerCase() : 'The answers so far', text: themes.length ? 'The way back that got the warmest answers.' : 'Not enough of the five-point questions to compare yet.', level: null });
  }

  const alerts = attention(form, A).sort((x, y) => (y.level === 'high') - (x.level === 'high'));
  if (alerts.length) {
    heading('Pay special attention', 'Worries, contradictions and anything flagged by hand. Written answers aren’t checked automatically, so read those yourself.');
    blocks.push({ type: 'alerts', items: alerts });
  }

  if (form === 'full') {
    if (themes.length > 3) {
      heading('The best ways back');
      blocks.push({ type: 'podium', items: themes.slice(0, 3).map(({ icon, big, label: l, tone }) => ({ icon, big, label: l, tone })) });
    }
    if (themes.length) {
      heading('How open each way is', '0% is all hard noes and 100% is all “Yes, please.” An open one can still hold a hard no, so those are counted beside it.');
      blocks.push({ type: 'meters', items: themes.map((x) => ({ icon: x.icon, big: x.big, label: x.label, value: x.value, tone: x.tone, caption: LEVELS[x.tone] + (x.never ? ', ' + x.never + ' with a hard no' : '') })) });
    }

    const card = [
      ['Pause word', words('pa-word')], ['Time needed', picks('pa-long')[0]], ['Who starts again', picks('pa-back')[0]],
      ['The dynamic', picks('dy-pause')[0]], ['Stepping out of it', picks('dy-signal')[0]],
      ['First, after a real safeword', picks('sc-first').join(', ')], ['Asking of the other', words('ag-you')], ['Offering', words('ag-me')]
    ].filter(([, v]) => v);
    if (card.length) {
      heading('The short version', 'For the fridge, or for the middle of it.');
      blocks.push({ type: 'rows', items: card.map(([k, v]) => ({ q: k, tags: [], lines: [{ text: clip(v) }] })) });
    }

    const phrase = (title, sub, tone, test) => {
      const items = scaled.filter((q) => isWord(q) && test(A[q.id].a)).map((q) => q.q + (A[q.id]['first-a'] ? (/[.?”]$/.test(q.q) ? '' : '.') + ' First: ' + A[q.id]['first-a'] : ''));
      if (items.length) { heading(title, sub); blocks.push({ type: 'chips', tone, items }); }
    };
    phrase('Say this', 'Phrases that are good to hear.', 4, (v) => v >= 3);
    phrase('Say this later', 'Good to hear, once something else has happened.', 2, (v) => v === 2);
    phrase('Don’t say this', 'Phrases that make it worse.', 0, (v) => v === 0 || v === 1);
    for (const [id, title] of [['w-best', 'The sentence that gets through'], ['w-worst', 'Never in anger']]) {
      if (words(id)) { heading(title); blocks.push({ type: 'text', text: words(id) }); }
    }

    const chips = (title, sub, want) => {
      const items = scaled.filter((q) => !isWord(q)).flatMap((q) => {
        const a = A[q.id];
        const first = (f) => (a['first-' + f] ? '. First: ' + a['first-' + f] : '');
        if (q.kind === 's') return a.v === want ? [q.q + first('v')] : [];
        return ['a', 'b'].filter((f) => a[f] === want).map((f) => q.q + ' (' + q.sides[f === 'a' ? 0 : 1].toLowerCase() + ')' + first(f));
      });
      if (items.length) { heading(title, sub); blocks.push({ type: 'chips', tone: want, items: items.slice(0, 60) }); }
    };
    chips('Yes, please', null, 4);
    chips('Not yet', 'And what has to come first, where it was said.', 2);
    chips('Off the table', 'Hard noes.', 0);
    if (picks('ag-floor').length) { heading('Neither of us, however angry'); blocks.push({ type: 'chips', tone: 0, items: picks('ag-floor') }); }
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
  blocks.push({ type: 'closing', text: 'These are places to start talking, not a record to hold each other to.' });
  return { title: 'Repair', preheader: 'Your answers are ready to read.', blocks };
}

const questions = (form) => E.questionsOf(FORMS, form);
const describe = (q, a) => E.describe(SCALE, q, a);

return {
  id: 'repair', name: 'Repair', icon: ICON,
  blurb: 'How you stop a fight, what you say and never say, what a real apology needs, and the agreements that keep it mended. Works with or without kink.',
  SCALE, FORMS, TAGS, LINE, ICON, guesses: [['ap-move', 'ap-other']], attention, buildReport
};
});
