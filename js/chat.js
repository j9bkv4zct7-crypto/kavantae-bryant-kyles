/* Site helper chat widget: free, client-side FAQ bot.
 * - No trackers, no cookies, nothing stored. Nothing leaves the visitor's browser unless they tap "Send this to Kavantae"
 *   (name, email, optional phone, message, the quote, design example links and attached files go to FormSubmit, a free form-to-email service).
 * - Answers come only from facts printed on the site's own pages. Quote prices come from RATE_CARD below.
 * - Anything it can't answer (or "I want to book") becomes a prefilled mailto: link.
 * Include with:  <link rel="stylesheet" href="css/chat.css">  +  <script src="js/chat.js" defer><\/script>
 */
(function () {
  'use strict';
  if (window.__kbSiteChat) return;
  window.__kbSiteChat = true;

  /* ====================================================================
     RATE CARD: every price the quote builder uses lives in this one object.
     Change a number here and the quotes, the checkbox labels and the totals
     all follow. Package prices and what each package includes come from
     index.html. The add-on rates are the owner's DRAFT rates (to review).
     ASSUMPTIONS to review (not stated on the site): Discord Full is treated
     as including 2 bot setups (includedCount), and every Discord package as
     including about 10 channels (one "channel set").
     ==================================================================== */
  var RATE_CARD = {
    email: 'kavantaebryantkyles@gmail.com',
    formEndpoint: 'https://formsubmit.co/ajax/kavantaebryantkyles@gmail.com',
    formPostEndpoint: 'https://formsubmit.co/kavantaebryantkyles@gmail.com',   // ordinary multipart POST, used only when files are attached
    rushPercent: 20,                         // rush = delivered in under 1 week; % added on top of package + add-ons
    vehicle: { inPerson: 40, prePurchase: 60, video: 20 },   // fixed prices, no estimate needed

    website: {
      packages: {                            // listed cheapest first; the cheaper package wins, ties go to the fuller one
        starter: { name: 'Website Starter Kit', price: 250, summary: 'a one-page, mobile-friendly website, a print-ready flyer, and a Google Business Profile description' },
        full:    { name: 'Full Launch', price: 400, summary: 'everything in the Starter Kit, plus social media graphics and a QR code that links to your booking page' }
      },
      addons: {                              // display order. perItem = priced per unit. includedIn = already in that package (never charged again).
        page:     { label: 'Extra page',                        price: 40, perItem: true, max: 9, overLabel: 'More than 10 pages' },
        gallery:  { label: 'Photo gallery',                     price: 30 },
        menu:     { label: 'Menu or price list section',        price: 30 },
        form:     { label: 'Contact or booking form',           price: 40 },
        logo:     { label: 'Simple logo',                       price: 40 },
        graphics: { label: 'Social media graphics',             price: 40, includedIn: ['full'] },
        copy:     { label: 'Copywriting help',                  price: 30 },
        domain:   { label: 'Domain hookup help',                price: 25 },
        qr:       { label: 'QR code that links to your booking page', onlyIn: ['full'], includedIn: ['full'] },
        store:    { label: 'Online store / payments',           custom: true }   // custom quote by email
      }
    },

    channelsPerSet: 10,                      // assumption: every Discord package covers about 10 channels
    discord: {
      packages: {
        basic: { name: 'Discord Basic', price: 150, summary: 'channels set up, categories that make sense, and clear server rules' },
        full:  { name: 'Discord Full',  price: 300, summary: 'everything in Discord Basic, plus roles, helpful bots, and a welcome flow for new members' }
      },
      addons: {
        channels:  { label: 'Extra channel set (about 10 channels)', price: 25, perItem: true, max: 5, overLabel: 'More than about 60 channels' },
        bots:      { label: 'Bot setup (moderation, leveling, music, etc.)', price: 20, perItem: true, max: 10, overLabel: 'More than 10 bot setups', includedCount: { full: 2 } },
        roles:     { label: 'Roles and permissions set up',       price: 25, includedIn: ['full'] },
        rolesExtra:{ label: 'Extra custom roles / permissions',   price: 25 },
        welcome:   { label: 'Welcome flow for new members',       price: 20, includedIn: ['full'] },   // priced like one bot setup
        tickets:   { label: 'Ticket / support system',            price: 30 },
        brand:     { label: 'Server icon and banner',             price: 25 },
        emoji:     { label: 'Custom emoji pack',                  price: 30 }
      }
    }
  };
  var EMAIL = RATE_CARD.email;
  var LINKEDIN = 'https://www.linkedin.com/services/page/368ab4349307367286/';
  var MAX_LEN = 300;

  // Site root, worked out from this script's own URL so links work from any page depth.
  var BASE = '';
  try {
    var cs = document.currentScript;
    if (cs && cs.src) BASE = cs.src.replace(/js\/chat\.js(\?.*)?(#.*)?$/, '');
  } catch (e) { BASE = ''; }

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------
     Text matching helpers: normalising, light stemming, typo tolerance
     ------------------------------------------------------------------ */
  function norm(s) {
    return String(s).toLowerCase()
      .replace(/[\u2019']/g, '')
      .replace(/\$/g, ' dollar ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function stem(w) {
    if (w.length > 4) {
      if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
      if (/(ss|us|is)$/.test(w)) return w;
      if (/s$/.test(w)) return w.slice(0, -1);
    }
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    return w;
  }
  // Optimal string alignment distance (counts a swap of two neighbouring letters as one typo)
  function osa(a, b) {
    var al = a.length, bl = b.length, i, j, d = [];
    for (i = 0; i <= al; i++) { d[i] = [i]; }
    for (j = 0; j <= bl; j++) { d[0][j] = j; }
    for (i = 1; i <= al; i++) {
      for (j = 1; j <= bl; j++) {
        var c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[al][bl];
  }
  function tokenMatches(t, k) {
    if (t === k.text) return true;
    var st = stem(t);
    if (st === k.stem) return true;
    if (k.exact) return false;
    if (k.text.length < 5 || t.length < 4) return false;
    if (t.charAt(0) !== k.text.charAt(0)) return false;
    var max = k.text.length >= 8 ? 2 : 1;
    if (Math.abs(t.length - k.text.length) > max) return false;
    if (osa(t, k.text) <= max) return true;
    return k.stem.length >= 5 && osa(st, k.stem) <= 1;
  }
  // Keyword spec: "word", "word:3" (weight), "=word" (exact only, no typo matching), "two words" (phrase)
  function parseKw(spec) {
    var w = 2, exact = false, text = spec, m = /^(.*):(\d+)$/.exec(spec);
    if (m) { text = m[1]; w = +m[2]; }
    if (text.charAt(0) === '=') { exact = true; text = text.slice(1); }
    var words = text.split(' ');
    return {
      text: text, w: w, exact: exact, phrase: words.length > 1,
      stem: stem(text), stemPhrase: words.map(stem).join(' ')
    };
  }

  /* ------------------------------------------------------------------
     Answers. Every fact below is taken from index.html, vehicle-help.html
     and creator-help.html. Where the site is silent, the answer says so
     and hands off to email (handoff: true).
     p = paragraphs, list = bullets, links = [{t, h, ext}], follow = chip ids
     ------------------------------------------------------------------ */
  var LINK_SERVICES = { t: 'See services and pricing', h: 'index.html#services' };
  var LINK_VEHICLE = { t: 'Open the Vehicle Help page', h: 'vehicle-help.html' };
  var LINK_CREATOR = { t: 'Open the Creator Help page', h: 'creator-help.html' };
  var LINK_WORK = { t: 'See the Work section', h: 'index.html#work' };

  var A = {
    greet: { p: ["Hi there! I'm the automated helper for this site (not a person). I can answer common questions about Kavantae's services, or pass your question to him by email.", 'Tap a topic below or type your question.'] },
    menu: { p: ['I can help with these topics. Tap one, or type your question.'], follow: ['pricing', 'websites', 'discord', 'tech', 'vehicle', 'creator', 'book'] },
    ack: { p: ['Great! Tap a topic below or type your question.'] },
    no: { p: ["No problem. I'm here if anything comes up."] },
    thanks: { p: ["You're welcome! Anything else I can help with?"], follow: ['book'] },
    bye: { p: ['Take care! Come back any time. If you have a question later, the email button is always here.'] },
    offtopic: { p: ["Ha, I'm only a little helper for this site, so I'll stick to questions about Kavantae's services: websites, Discord servers, tech help, vehicle help and creator help."] },

    human: {
      p: ["I'm an automated helper, not a person. I answer common questions from what's on this site, and anything I can't answer goes to Kavantae by email."],
      handoff: true
    },
    privacy: {
      p: ["This chat runs in your browser and nothing is saved. Nothing leaves your device unless you choose to: if you tap Send to Kavantae, your name, email, phone, message, any design example links and any files you attach go to him through FormSubmit, a free form service. Or you can open an email in your own email app."]
    },
    quote: {
      p: ["I can total an estimate for a website or a Discord server (add-ons like extra pages, a logo, bots and more), and I'll pick the best-value package for what you need. Vehicle Help has set prices, and Creator Help is custom, so for that one I'll collect a few details and pass them on.", 'What would you like a quote for?'],
      follow: ['quoteWebsite', 'quoteDiscord', 'quoteVehicle', 'quoteCreator']
    },

    pricing: {
      p: ["Here are the prices listed on the site:"],
      list: [
        'Website Starter Kit: $250',
        'Full Launch (website plus extras): $400',
        'Discord Basic: $150',
        'Discord Full: $300',
        'Senior Tech Help: contact for pricing',
        'Vehicle Help: in-person inspection $40, pre-purchase used car inspection $60, video consult $20',
        'Creator Help: custom packages, with pricing up front'
      ],
      p2: ['For websites and Discord builds you see a preview before you pay.'],
      links: [LINK_SERVICES], follow: ['quote', 'websites', 'discord', 'book']
    },
    websites: {
      topic: 'Website',
      p: ['Websites come in two packages:'],
      list: [
        'Website Starter Kit, $250: a one-page, mobile-friendly website, a print-ready flyer, and a Google Business Profile description.',
        'Full Launch, $400: everything in the Starter Kit, plus social media graphics and a QR code that links to your booking page.'
      ],
      p2: ['You see a full preview before you pay. Websites are built for clients anywhere online.'],
      links: [LINK_SERVICES], follow: ['quoteWebsite', 'process', 'samples', 'book']
    },
    discord: {
      topic: 'Discord server',
      p: ['Discord servers come in two packages:'],
      list: [
        'Discord Basic, $150: channels set up, categories that make sense, and clear server rules.',
        'Discord Full, $300: everything in Basic, plus roles, helpful bots, and a welcome flow for new members.'
      ],
      p2: ['You see a preview before anything is final, and servers are built for clients anywhere online. For an example, see The Eldritch Court in the Work section.'],
      links: [LINK_WORK], follow: ['quoteDiscord', 'process', 'samples', 'book']
    },
    tech: {
      topic: 'Senior Tech Help',
      p: ['Senior Tech Help is friendly, hands-on help for older adults, right in your home in the Savannah area. There\'s nothing to buy: Kavantae guides you through setting up and using the apps, programs and devices you want to use, in plain language, until you feel confident.', 'He can help with:'],
      list: [
        'Setting up accounts and email',
        'Wi-Fi and internet connection issues',
        'Finding and using websites',
        'Bluetooth speakers and device connections',
        'Setting up a new computer or phone',
        'Learning the apps and programs you want to use'
      ],
      p2: ['Pricing is by contact. Email him to ask.'],
      follow: ['book', 'area']
    },
    techPrice: {
      topic: 'Senior Tech Help',
      p: ["Senior Tech Help is listed as \u201Ccontact for pricing\u201D, so I don't have a price to quote. It's in-home, hands-on help for older adults in the Savannah area, and the site says there's nothing to buy. Email Kavantae to ask about it."],
      handoff: true
    },
    vehicle: {
      topic: 'Vehicle Help',
      p: ["Vehicle Help is a basic professional visual inspection of everything to do with basic services and routine maintenance, from a real working mechanic. It's appointment based only.", 'Three options:'],
      list: [
        'In-person inspection, $40: local to the Savannah area',
        'Pre-purchase used car inspection, $60',
        'Video consult, $20: he tells you what to check and look for, from anywhere'
      ],
      p2: ["It isn't a full diagnostic or a guarantee of a vehicle's condition. If he sees something that needs a deeper look, he'll tell you."],
      links: [LINK_VEHICLE], follow: ['vehicleCheck', 'prepurchase', 'video', 'book']
    },
    vehiclePrice: {
      topic: 'Vehicle Help',
      p: ['Vehicle Help prices:'],
      list: ['In-person inspection: $40', 'Pre-purchase used car inspection: $60', 'Video consult: $20'],
      p2: ["Everything is by appointment. Email Kavantae about what your car is doing (or which used car you like) and he'll get back to you to set up a time."],
      handoff: true
    },
    prepurchasePrice: {
      topic: 'Vehicle Help',
      p: ['A pre-purchase used car inspection is $60, by appointment and local to the Savannah area. If you are not local, a video consult is $20 and walks you through what to check and look for.', "Email Kavantae which car you're looking at and he'll get back to you to set up a time."],
      handoff: true
    },
    videoPrice: {
      topic: 'Vehicle Help',
      p: ["A video consult is $20, by appointment, and works from anywhere. Kavantae tells you what to check and look for yourself. An in-person inspection is $40 and a pre-purchase used car inspection is $60 (both local to the Savannah area).", 'Email him to set up a time.'],
      handoff: true
    },
    vehicleCheck: {
      topic: 'Vehicle Help',
      p: ['A basic professional visual inspection covers:'],
      list: [
        'Brakes: pads and rotors, visually',
        'Tires: tread depth and wear patterns',
        'Fluids: levels and condition',
        'Belts and hoses',
        'Battery and terminals',
        'Lights: headlights, brake lights, and signals',
        'Wiper blades',
        'Suspension and steering, visually',
        'Leaks under the car and under the hood',
        'Filters',
        'Noises, on a short listen'
      ],
      p2: ["An in-person inspection is $40. It's not a full diagnostic: some problems only show up with diagnostic tools, on a lift, or on a test drive."],
      links: [LINK_VEHICLE], follow: ['prepurchase', 'video', 'book']
    },
    prepurchase: {
      topic: 'Vehicle Help',
      p: ["Planning to buy a used car? It's worth having a real mechanic look at it before you hand over your hard-earned money. A pre-purchase used car inspection is $60, local to the Savannah area, by appointment, and you get an honest rundown of what he finds.", "Not local? A video consult ($20) can walk you through what to check and look for."],
      links: [LINK_VEHICLE], follow: ['vehicleCheck', 'video', 'book']
    },
    video: {
      topic: 'Vehicle Help',
      p: ["Not local? Vehicle Help video consults work from anywhere. Kavantae tells you what to check and look for yourself and answers your questions in plain English. Like everything under Vehicle Help, it's by appointment. A video consult is $20."],
      links: [LINK_VEHICLE], follow: ['vehicleCheck', 'book']
    },
    creator: {
      topic: 'Creator Help',
      p: ["Creator Help is for people who make content and want ideas, don't want to market it themselves, or want a reliable assistant. Pick one service or mix a few:"],
      list: [
        'Content ideas and planning: hooks, series ideas, and a posting calendar',
        'Promotion and posting: captions, hashtags, cross-posting across TikTok, X, Facebook, YouTube and Discord, and scheduling',
        'Creator assistant: inbox and comment help, organizing and admin tasks, and research for your content',
        'AI-powered extras: thumbnails and graphics, edits for your videos and images, and promo assets'
      ],
      p2: ["Packages are custom. Message him the type of content you make and the services you'd like."],
      links: [LINK_CREATOR], follow: ['prepare', 'book']
    },
    creatorPrice: {
      topic: 'Creator Help',
      p: ["Creator Help is custom packages, so there's no fixed price list. Kavantae suggests the services and a package that fit your goals and budget, with pricing up front, before you approve anything. Email him your content type and the services you'd like to get started."],
      handoff: true
    },
    prepare: {
      p: ['It depends on the service. A few quick details are plenty:'],
      list: [
        'Website or Discord: what you do, who you serve, and the look you like',
        'Vehicle Help: what your car is doing, or which used car you are thinking about buying',
        "Tech help: what you'd like help with",
        "Creator Help: your platforms, content type, goals, the services you'd like, and a rough budget"
      ],
      follow: ['book']
    },
    book: {
      p: ["The easiest way to get started is email. Tell Kavantae what you need and he'll get back to you with next steps.", "Vehicle Help is appointment only: after you email, you'll pick a time that works for both of you."],
      handoff: true, handoffLabel: 'Email Kavantae', follow: ['prepare']
    },
    process: {
      p: ['For websites and Discord servers it takes three steps:'],
      list: [
        'Tell him about your business: what you do, who you serve, and the look you like',
        "See a full preview before you pay, and tell him what to adjust before anything is final",
        'Launch once you approve it'
      ],
      p2: ['Vehicle Help and Creator Help start the same way: you email him, then set a time (vehicle) or get a custom plan (creator).'],
      links: [LINK_SERVICES], follow: ['websites', 'discord', 'book']
    },
    samples: {
      p: ['The Work section shows examples:'],
      list: [
        'Apex Mobile Auto Detailing: a demo for a fictional business, with a mobile-friendly website and a print-ready flyer with a QR code',
        'The Eldritch Court: a Discord server for an author, with categories, a welcome post, rules and roles',
        "Miss Dessa's Porch Plates: a fictional Southern food truck site with a menu, a weekly route, catering packages and an inquiry form",
        'Junia Alder Studio: a fictional freelance artist portfolio with a gallery, commission tiers and pricing, and an inquiry form'
      ],
      p2: ['Tap a sample image to see it full size, or open a demo site to explore it.'],
      links: [LINK_WORK, { t: "Try the food truck demo", h: 'demos/miss-dessas-porch-plates/index.html' }, { t: 'Try the artist portfolio demo', h: 'demos/junia-alder-art/index.html' }], follow: ['websites', 'discord', 'book']
    },
    about: {
      p: ["Kavantae Bryant-Kyles is an automotive technician in Savannah, GA who also writes and creates. He builds websites and Discord servers, and offers tech help for seniors, vehicle inspections and creator help.", 'His approach: clear pricing, honest communication, and plain language, never jargon.'],
      links: [{ t: 'Read more on the site', h: 'index.html#about' }], follow: ['book']
    },
    linkedin: {
      p: ['Kavantae also has a LinkedIn services page.'],
      links: [{ t: 'View his LinkedIn services page', h: LINKEDIN, ext: true }]
    },
    guarantee: {
      p: ["Here's what the site says:"],
      list: [
        'Websites and Discord servers: you see a full preview before you pay and tell him what to adjust before anything is final.',
        "Vehicle Help is a basic visual inspection. It isn't a full diagnostic or a guarantee of a vehicle's condition.",
        "Creator Help: he can't promise follower counts, views, or guaranteed results. What he does promise is thoughtful work, clear communication, and a plan built around your content."
      ],
      p2: ["The site doesn't list a written warranty, so email him if you need more detail."],
      handoff: true
    },

    /* ---- Things the site does not answer: say so, then hand off ---- */
    turnaround: {
      p: ["The site says turnaround is fast, but it doesn't give a number of days or a time for anything, and I don't want to guess. Email Kavantae with what you need and when, and he'll tell you."],
      handoff: true
    },
    payment: {
      p: ["For websites and Discord builds, you see a preview before you pay. The site doesn't say which payment methods are accepted or whether a deposit is needed, so Kavantae will answer that by email."],
      handoff: true
    },
    refund: {
      p: ["The site doesn't spell out policies like refunds, cancellations, contracts or minimums, so I don't want to guess. What it does say: for websites and Discord builds you see a preview first and can tell Kavantae what to adjust before anything is final. Please ask him about the rest by email."],
      handoff: true
    },
    afterLaunch: {
      p: ["You can ask for adjustments to your preview before anything is final. The site doesn't say anything about hosting, domain names, or updates after launch, so Kavantae will answer that by email."],
      handoff: true
    },
    hours: {
      p: ["Kavantae takes questions and bookings by email. The site doesn't list a phone number or business hours, and Vehicle Help is appointment only: you'll pick a time that works for both of you."],
      handoff: true
    },
    discount: {
      p: ["I don't see any discounts, bundles, or free estimates listed on the site, so I can't promise one. Send Kavantae a message and ask."],
      handoff: true
    },
    other: {
      p: ["The site lists websites and flyers, Discord servers, senior tech help, vehicle help and creator help. Need something a little different? Send Kavantae a message and he'll tell you whether he can work it out."],
      handoff: true
    },
    repair: {
      p: ["The site describes inspections, builds and guided help, not repairs or fixing devices, so I don't want to guess. Email Kavantae with what you need and he'll tell you."],
      handoff: true
    },
    makes: {
      p: ["The site doesn't list limits on makes or models. It just says Vehicle Help covers basic services and routine maintenance. Email Kavantae the year, make and model and what's going on, and he'll let you know."],
      handoff: true
    },
    credentials: {
      p: ["The site doesn't list certifications, insurance, reviews, or years of experience, so I can't answer that. It does say he's an automotive technician in Savannah, and you can see examples in the Work section. For specifics, ask him by email."],
      links: [LINK_WORK], handoff: true
    },
    area: {
      p: ["Kavantae is based in Savannah, GA. Websites, Discord servers and Creator Help work for clients anywhere online. Tech help and in-person vehicle inspections are in the Savannah area, and vehicle video consults work from anywhere.", "The site doesn't list exact towns or distances, so if you're not sure you're in range, email him your city."],
      handoff: true
    },
    fallback: {
      p: ["I'm not sure about that one, and I'd rather not guess. Kavantae can answer it by email. Tap below and your question will be filled in for you."],
      handoff: true, fallback: true
    }
  };

  var CHIP_LABEL = {
    pricing: 'Pricing', websites: 'Websites', discord: 'Discord', tech: 'Tech help', vehicle: 'Vehicle help',
    creator: 'Creator marketing', book: 'Book / contact', quote: 'Get a quote',
    quoteWebsite: 'Website quote', quoteDiscord: 'Discord server quote', quoteVehicle: 'Vehicle Help prices', quoteCreator: 'Creator Help details',
    vehicleCheck: 'What do you check?', prepurchase: 'Used-car inspection', video: 'Video consult',
    process: 'How it works', samples: 'See examples', prepare: 'What to send', area: 'Where do you work?'
  };
  var QUICK = ['pricing', 'quote', 'websites', 'discord', 'tech', 'vehicle', 'creator', 'book'];

  /* ------------------------------------------------------------------
     Intents: keywords (see parseKw). kind: topic | qtype | misc
     ------------------------------------------------------------------ */
  var INTENTS = [
    // Specific question types first (they win ties against topics)
    { id: 'turnaround', kind: 'qtype', kw: ['how long:5', 'how fast:4', 'how soon:4', 'how quickly:4', 'how many days:4', 'turnaround:4', 'turn around:4', 'timeline:3', 'timeframe:3', 'time frame:3', 'deadline:3', 'rush:3', 'asap:3', 'ready by:3', 'when will:3', 'quick:1', 'fast:1', 'quickly:1', 'speed:1', 'days:1', 'weeks:1'] },
    { id: 'payment', kind: 'qtype', kw: ['payment:4', 'payments:4', 'how do i pay:5', 'how to pay:5', 'how much do i pay:2', 'deposit:4', 'up front:3', 'upfront:3', 'venmo:4', 'paypal:4', 'zelle:4', 'cashapp:4', 'cash app:4', 'credit card:4', 'debit:3', 'invoice:4', 'financing:4', 'payment plan:5', 'pay later:5', 'pay after:5', 'pay when:4',  'accept cash:4', 'accept card:4', 'pay:1', 'cash:2', 'card:1', 'checks:1'] },
    { id: 'refund', kind: 'qtype', kw: ['refund:5', 'money back:5', 'cancel:4', 'cancellation:4', 'dont like it:4', 'not happy:4', 'unhappy:4', 'not satisfied:4', 'dissatisfied:4', 'return:2', 'policy:4', 'policies:4', 'terms:3', 'contract:4', 'agreement:3', 'minimum:4', 'fine print:4', 'nda:3'] },
    { id: 'afterLaunch', kind: 'qtype', kw: ['hosting:4', 'host:2', 'hosted:3', 'domain:4', 'domains:4', 'domain name:5', 'maintenance:4', 'maintain:3', 'after launch:5', 'after its live:5', 'update later:4', 'updates later:4', 'make changes:3', 'change it later:4', 'ongoing:3', 'monthly:3', 'subscription:3', 'wordpress:4', 'wix:4', 'squarespace:4', 'revision:4', 'revisions:4', 'edits after:4', 'changes after:4', 'adjust:2', 'adjustments:3', 'tweak:3', 'ownership:3', 'own the site:4', 'own the website:4', 'seo:4', 'google ranking:4'] },
    { id: 'hours', kind: 'qtype', kw: ['hours:4', 'open:2', 'opening:3', 'what time:3', 'availability:4', 'available:2', 'weekend:4', 'weekends:4', 'evening:3', 'evenings:3', 'after work:4', 'phone number:5', 'your number:4', 'call you:4', 'call him:4', 'give you a call:4', 'text you:4', 'text him:4', 'text message:3', 'whats your number:5', 'walk in:4', 'walk ins:4', 'drop in:4', 'drop by:4', 'saturday:3', 'sunday:3', 'monday:2', 'friday:2', 'tomorrow:2', 'today:1', 'phone:1', 'call:1', 'calling:1', 'schedule:1'] },
    { id: 'discount', kind: 'qtype', kw: ['discount:5', 'discounts:5', 'coupon:5', 'promo:3', 'promo code:5', 'deal:3', 'deals:3', 'sale:3', 'military:4', 'veteran:3', 'bundle:4', 'package deal:5', 'free estimate:5', 'free quote:5', 'free consultation:5', 'free consult:5', 'free inspection:5', 'free trial:5', 'negotiate:4', 'cheaper:4', 'lower price:4', 'best price:4', 'student:3', 'first time:2', 'freebie:3', 'for free:3', 'is it free:5', 'is this free:5'] },
    { id: 'repair', kind: 'qtype', kw: ['repair:5', 'repairs:5', 'fix:3', 'fixing:4', 'replace:3', 'replacement:3', 'oil change:5', 'tune up:5', 'tow:4', 'towing:4', 'body shop:5', 'body work:5', 'install:3', 'installation:3', 'mobile mechanic:5', 'can you fix:5', 'diagnose:3', 'diagnostic:3', 'diagnostics:3', 'warning light:4', 'check engine:4', 'transmission:4', 'engine:2', 'alignment:4', 'smog:4', 'emissions:4', 'state inspection:5', 'parts:3'] },
    { id: 'makes', kind: 'qtype', kw: ['do you work on:5', 'honda:4', 'toyota:4', 'ford:4', 'chevy:4', 'chevrolet:4', 'bmw:4', 'mercedes:4', 'tesla:4', 'electric:3', 'hybrid:4', 'diesel:4', 'volkswagen:4', 'vw:4', 'audi:4', 'dodge:4', 'jeep:4', 'nissan:4', 'hyundai:4', 'kia:4', 'subaru:4', 'mazda:4', 'lexus:4', 'gmc:4', 'ram:3', 'motorcycle:4', 'rv:3', 'boat:4', 'make and model:5', 'foreign:3', 'european:3', 'import:3', 'classic car:4', 'what kinds of cars:5', 'what types of cars:5', 'what cars:4', 'which cars:4', 'any car:3', 'any vehicle:3'] },
    { id: 'credentials', kind: 'qtype', kw: ['certified:5', 'certification:5', 'certifications:5', 'certificate:4', 'licensed:5', 'license:4', 'insured:5', 'insurance:5', 'bonded:4', 'experience:4', 'experienced:4', 'years:2', 'qualified:4', 'qualifications:4', 'credentials:5', 'references:4', 'reference:4', 'reviews:4', 'review:2', 'testimonials:5', 'testimonial:5', 'reputation:4', 'trust:2', 'trustworthy:3', 'legit:4', 'legitimate:4', 'ase:4', 'background check:5', 'can i trust:5', 'is this real:4', 'scam:4'] },
    { id: 'area', kind: 'qtype', kw: ['where:3', 'location:4', 'located:4', 'address:4', 'service area:5', 'serve:2', 'travel:3', 'how far:5', 'distance:4', 'come to me:5', 'come to my:5', 'come to our:5', 'come to us:5', 'house call:5', 'house calls:5', 'at my house:5', 'at my home:5', 'in person:3', 'in person:3', 'local:3', 'nearby:3', 'near me:4', 'savannah:3', 'pooler:4', 'garden city:4', 'richmond hill:4', 'tybee:4', 'hinesville:4', 'bluffton:4', 'hilton head:4', 'statesboro:4', 'georgia:3', 'carolina:3', 'florida:3', 'jacksonville:4', 'atlanta:4', 'outside savannah:5', 'out of town:4', 'out of state:4', 'remote:3', 'remotely:3', 'zip:2', 'city:2', 'state:1'] },
    { id: 'guarantee', kind: 'qtype', kw: ['guarantee:5', 'guarantees:5', 'guaranteed:5', 'warranty:5', 'promise:3', 'results:3', 'follower:3', 'followers:3', 'viral:4', 'views:3', 'go viral:5', 'liability:4', 'what if:2', 'satisfaction:4', 'risk:3'] },
    { id: 'human', kind: 'qtype', kw: ['human:4', 'real person:5', 'robot:4', 'bot:3', 'are you a bot:5', 'are you real:5', 'are you ai:5', 'automated:4', 'speak to someone:5', 'speak with someone:5', 'talk to someone:5', 'talk to a person:5', 'talk to a human:5', 'talk to kavantae:5', 'speak to kavantae:5', 'speak with kavantae:5', 'who am i talking:5', 'who is this:4', 'who are you:4', 'are you kavantae:5', 'are you a person:5', 'chatgpt:4', 'ai:1'] },
    { id: 'privacy', kind: 'qtype', kw: ['privacy:5', 'private:3', 'data:3', 'tracking:4', 'tracked:4', 'cookies:4', 'is this chat:4', 'chat saved:5', 'recorded:4', 'stored:3', 'store my:4', 'secure:3', 'safe to:3', 'personal information:5', 'personal info:5', 'info saved:5', 'information saved:5', 'my info:3', 'my information:4', 'my data:4', 'who sees:4', 'who gets:3', 'share my:4', 'shared:2'] },
    { id: 'prepare', kind: 'qtype', kw: ['what do you need:5', 'what do i need:4', 'what should i send:5', 'what should i include:5', 'what to include:5', 'what to send:5', 'what info:5', 'what information:5', 'what details:5', 'what do i tell:4', 'what do i say:4', 'what should i say:5', 'what do i email:4', 'what should i email:5', 'what should i bring:4', 'what to bring:4', 'need from me:5', 'what do you need from me:6', 'how do i prepare:5', 'ready for:2'] },
    { id: 'process', kind: 'qtype', kw: ['how does it work:5', 'how it work:5', 'hows it work:5', 'how this works:5', 'how this work:5', 'how do it work:5', 'how does that work:5',  'how it works:5', 'how does this work:5', 'how do you work:4', 'how does the process:5', 'process:3', 'steps:3', 'what happens:3', 'what happens next:5', 'next steps:4', 'preview:4', 'before i pay:5', 'before you pay:5', 'before paying:5', 'see it first:4', 'see before:4', 'mockup:4', 'draft:2', 'proof:3', 'try before:4'] },
    { id: 'samples', kind: 'qtype', kw: ['portfolio:5', 'sample:4', 'samples:4', 'example:3', 'examples:3', 'demo:4', 'demos:4', 'work samples:5', 'past work:5', 'previous work:5', 'your work:3', 'see your work:5', 'show me:3', 'apex:4', 'eldritch:4', 'eldritch court:5', 'screenshots:3', 'gallery:3', 'food truck:5', 'porch plates:5', 'dessa:5', 'junia:5', 'junia alder:6', 'artist portfolio:5', 'freelance artist:4', 'portfolio site:4', 'what have you built:5', 'what have you made:5', 'what have you done:5', 'built before:4', 'done before:3'] },
    { id: 'menu', kind: 'qtype', kw: ['help:2', 'menu:3', 'options:3', 'topics:3', 'services:3', 'service:2', 'what can i ask:5', 'what do you know:4', 'commands:3', 'how can you help:5', 'how can you help me:6', 'where do i start:4', 'i dont know what i need:5', 'not sure what i need:5', 'what do you recommend:4', 'which one:3', 'which package:3', 'which service:4', 'what should i get:4', 'where should i start:4'] },
    { id: 'quote', kind: 'qtype', kw: ['get a quote:6', 'request a quote:6', 'quote builder:7', 'price estimate:6', 'free quote:2', 'custom quote:4', 'quote:3', 'quotes:3', 'estimate:4', 'estimates:4', 'ballpark:4', 'how much would it cost:6', 'what would it cost:6', 'calculate:3', 'calculator:4', 'total:2'] },
    { id: 'linkedin', kind: 'qtype', kw: ['linkedin:5', 'linked in:5'] },
    { id: 'about', kind: 'qtype', kw: ['about you:5', 'about kavantae:5', 'about him:4', 'who is kavantae:5', 'who is he:4', 'whos kavantae:5', 'kavantae:2', 'owner:3', 'background:3', 'your story:4', 'tell me about yourself:5', 'mechanic by day:4', 'what do you do:4', 'what do you offer:4', 'what services:4', 'what services do you:5', 'services offered:4', 'your services:4', 'what can you do:4', 'what can you help:4', 'what else:2'] },
    { id: 'book', kind: 'qtype', kw: ['book:4', 'booking:4', 'appointment:3', 'appointments:3', 'make an appointment:5', 'set up a time:5', 'set a time:5', 'schedule an appointment:5', 'hire:4', 'hiring:4', 'get started:5', 'sign up:4', 'sign me up:5', 'contact:4', 'contact you:5', 'contact him:5', 'email:4', 'email you:5', 'email him:5', 'emailing:4', 'reach you:5', 'reach him:5', 'reach out:5', 'get in touch:5', 'talk to you:4', 'message you:5', 'message him:5', 'write you:3', 'work with you:5', 'work together:4', 'interested:3', 'sounds good:2', 'lets do it:4', 'lets go:3', 'i want to:2', 'i would like to:2', 'id like to:2', 'i want:2', 'i need:1', 'order:3', 'start:2', 'send a message:5', 'consultation:3', 'consult:2', 'appoint:3'] },

    // Services (topics)
    { id: 'websites', kind: 'topic', hint: 'Website', price: 'websites', chip: 'websites', kw: ['website:4', 'websites:4', 'web site:4', 'webpage:4', 'web page:4', 'web design:5', 'webdesign:5', 'web:2', 'starter kit:5', 'starter:3', 'full launch:5', 'launch:3', 'flyer:4', 'flyers:4', 'google business:5', 'business profile:5', 'google profile:4', 'qr code:5', 'qr:3', 'social media graphics:5', 'landing page:5', 'one page:4', 'single page:4', 'online presence:5', 'mobile friendly:4', 'build me a site:5', 'build a site:5', 'make a site:5', 'make me a site:5', 'make a website:5', 'build a website:5', 'my business:2', 'small business:3', 'site:1', 'online:1', 'logo:1'] },
    { id: 'discord', kind: 'topic', hint: 'Discord server', price: 'discord', chip: 'discord', kw: ['discord:5', 'server:3', 'servers:3', 'channels:3', 'channel:2', 'roles:3', 'role:2', 'bots:3', 'bot:1', 'welcome flow:5', 'discord basic:6', 'discord full:6', 'moderator:3', 'community:3', 'categories:2', 'rules:2', 'members:2', 'welcome:2', 'gaming server:4', 'eldritch:1'] },
    { id: 'tech', kind: 'topic', hint: 'Senior Tech Help', price: 'techPrice', chip: 'tech', kw: ['tech help:5', 'tech support:5', 'tech:3', 'technology:3', 'senior:4', 'seniors:4', 'senior tech help:6', 'elderly:4', 'older adult:5', 'older adults:5', 'old people:4', 'older people:4', 'grandma:4', 'grandmother:4', 'grandpa:4', 'grandfather:4', 'grandparent:4', 'grandparents:4', 'my mom:3', 'my dad:3', 'my mother:3', 'my father:3', 'my parents:3', 'in home:4', 'in-home:4', 'computer:3', 'computers:3', 'laptop:3', 'iphone:3', 'android:3', 'ipad:3', 'tablet:3', 'smartphone:3', 'phone:2', 'wifi:4', 'wi fi:4', 'internet:3', 'router:3', 'bluetooth:4', 'speaker:3', 'speakers:3', 'printer:3', 'email account:4', 'set up my:3', 'setting up:3', 'new phone:4', 'new computer:4', 'apps:2', 'app:1', 'device:2', 'devices:2', 'facebook:1', 'password:2', 'passwords:2', 'confusing:2', 'confused:2', 'learn:1', 'learning:1'] },
    { id: 'vehicle', kind: 'topic', hint: 'Vehicle Help', price: 'vehiclePrice', chip: 'vehicle', kw: ['vehicle:4', 'vehicles:4', 'car:3', 'cars:3', 'truck:3', 'suv:3', 'van:2', 'brake:3', 'brakes:3', 'noise:3', 'noises:3', 'noisy:3', 'sound:1', 'sounds:2', 'squeak:3', 'squeal:3', 'squealing:3', 'squeaking:3', 'grinding:3', 'grind:3', 'rattle:3', 'rattling:3', 'clunk:3', 'clunking:3', 'vibration:3', 'shaking:3', 'inspection:4', 'inspect:4', 'inspections:4', 'mechanic:4', 'mechanics:3', 'weird noise:5', 'strange noise:5', 'weird noises:5', 'tire:2', 'tires:2', 'tyre:2', 'fluid:2', 'fluids:2', 'oil:2', 'battery:2', 'leak:3', 'leaking:3', 'check my car:5', 'look at my car:5', 'look over my car:5', 'dealership:3', 'second opinion:5',  'quote for my car:4', 'death cart:5', 'vehicle help:6', 'car help:5', 'auto:2', 'automotive:2', 'driving:1'] },
    { id: 'vehicleCheck', kind: 'topic', hint: 'Vehicle Help', price: 'vehiclePrice', chip: 'vehicleCheck', kw: ['what do you check:6', 'what you check:6', 'what does the inspection cover:6', 'what does it cover:6', 'what is covered:5', 'what is included:3', 'what do you inspect:6', 'what do you look at:6', 'what gets checked:6', 'what is checked:5', 'checklist:5', 'cover:2', 'covers:2', 'covered:2', 'belts:3', 'belt:3', 'hoses:3', 'hose:3', 'wiper:3', 'wipers:3', 'filters:3', 'filter:3', 'tread:3', 'rotors:3', 'pads:3', 'suspension:3', 'steering:3', 'terminals:3', 'headlights:3', 'lights:2', 'brakes:1', 'tires:1', 'fluids:1', 'battery:1', 'check:1', 'inspect:1'] },
    { id: 'prepurchase', kind: 'topic', hint: 'Vehicle Help', price: 'prepurchasePrice', chip: 'prepurchase', kw: ['used car:8', 'used cars:8', 'used vehicle:6', 'pre purchase:6', 'prepurchase:6', 'pre-purchase:6', 'before i buy:7', 'before buying:6', 'before you buy:6', 'buying a car:6', 'buy a car:6', 'buying a used:6', 'buy a used:6', 'thinking about buying:5', 'thinking of buying:5', 'planning to buy:5', 'planning on buying:5', 'looking to buy:4', 'dealer:2', 'private seller:5', 'seller:3', 'lemon:5', 'craigslist:3', 'marketplace:3', 'carfax:4', 'look at a car:5', 'inspect a car:5', 'inspect the car:5', 'second hand:5', 'secondhand:5', 'pre owned:5', 'preowned:5', 'buying:1', 'purchase:2'] },
    { id: 'video', kind: 'topic', hint: 'Vehicle Help', price: 'videoPrice', chip: 'video', kw: ['video consult:9', 'video consultation:9', 'video call:8', 'video chat:8', 'over video:8', 'on video:4', 'by video:8', 'through video:8', 'via video:8', 'facetime:8', 'video:2', 'not local:5', 'not near:4', 'long distance:5', 'from anywhere:4', 'remote:1', 'remotely:1', 'virtual:3', 'virtually:3', 'tell me what to check:5', 'what to look for:3'] },
    { id: 'creator', kind: 'topic', hint: 'Creator Help', price: 'creatorPrice', chip: 'creator', kw: ['=creator:4', '=creators:4', 'content:3', 'content creator:6', 'content ideas:6', 'creator help:6', 'marketing:4', 'market:2', 'promote:4', 'promotion:4', 'promoting:4', 'promoter:4', 'posting:3', 'post:1', 'caption:3', 'captions:3', 'hashtag:3', 'hashtags:3', 'tiktok:4', 'youtube:4', 'instagram:4', 'twitch:4', 'streamer:4', 'streaming:3', 'stream:2', 'influencer:4', 'youtuber:4', 'tiktoker:4', 'thumbnail:4', 'thumbnails:4', 'graphics:2', 'videos:2', 'edit my videos:5', 'video editing:5', 'edits:2', 'assistant:4', 'virtual assistant:6', 'personal assistant:5', 'social media:3', 'social media manager:5', 'grow my channel:5', 'grow my page:5', 'my channel:4', 'my page:2', 'my account:2', 'audience:3', 'followers:2', 'reach more people:4', 'ideas:2', 'idea:1', 'hooks:3', 'cross post:4', 'cross posting:4', 'scheduling posts:5', 'ai powered:4', 'ai extras:5', 'admin:2', 'inbox:2', 'research:2', 'artist:1', 'podcast:3', 'podcaster:3', 'musician:2', 'writer:2', 'blogger:3'] },
    { id: 'other', kind: 'qtype', kw: ['something different:5', 'something else:4', 'custom:2', 'customized:3', 'custom work:4', 'not listed:5', 'bespoke:4', 'special request:5', 'ecommerce:5', 'e commerce:5', 'online store:5', 'sell products:5', 'sell online:5', 'shopify:5', 'web store:5', 'branding:4', 'logo design:5', 'logos:4', 'graphic design:5', 'business cards:5', 'photography:4', 'photographer:4', 'app development:5', 'mobile app:5', 'build an app:5', 'make an app:5', 'software:3', 'database:3', 'automation:3', 'chatbot:3', 'translate:3', 'translation:3', 'copywriting:4', 'editing:2', 'resume:3', 'tutoring:4', 'tutor:3', 'lessons:3', 'cybersecurity:4', 'hacked:3', 'virus:3', 'malware:3', 'data recovery:4', 'cctv:4', 'cameras:3', 'smart home:5', 'alexa:3', 'networking:3'] },
    { id: 'pricing', kind: 'price', kw: ['price:4', 'prices:4', 'pricing:4', 'priced:4', 'cost:4', 'costs:4', 'how much:5', 'rate:3', 'rates:3', 'fee:3', 'fees:3', 'charge:3', 'charges:3', 'dollar:2', 'dollars:2', 'afford:3', 'affordable:3', 'cheap:3', 'cheapest:3', 'lowest price:4',  'expensive:3', 'price list:5', 'what do you charge:6', 'package:2', 'packages:2', 'plan:1', 'plans:1', 'budget:3', 'worth:1', 'free:2', '=quote:3', 'pricey:3', 'rates:3', 'whats the price:6', 'how much is:5', 'how much does:5', 'how much for:5', 'how much are:5'] },

    // Small talk
    { id: 'greet', kind: 'misc', kw: ['hi:3', 'hello:3', 'hey:3', 'heya:3', 'howdy:3', 'yo:2', 'sup:2', 'greetings:3', 'good morning:3', 'good afternoon:3', 'good evening:3', 'hola:3', 'whats up:3'] },
    { id: 'thanks', kind: 'misc', kw: ['thanks:3', 'thank you:3', 'thank:3', 'thx:3', 'ty:3', 'appreciate:3', 'cheers:3', 'helpful:2', 'great:1', 'awesome:2', 'perfect:2'] },
    { id: 'bye', kind: 'misc', kw: ['bye:3', 'goodbye:3', 'see ya:3', 'see you:3', 'see you later:4', 'talk later:4', 'catch you later:4', 'ttyl:3', 'gtg:3', 'cya:3', 'nevermind:3', 'never mind:3'] },
    { id: 'ack', kind: 'misc', kw: ['yes:3', 'yeah:3', 'yep:3', 'yup:3', 'sure:3', 'ok:3', 'okay:3', 'alright:2'] },
    { id: 'no', kind: 'misc', kw: ['no:3', 'nope:3', 'nah:3', 'nothing:2', 'thats all:3', 'im good:3', 'all good:3'] },
    { id: 'offtopic', kind: 'misc', kw: ['weather:3', 'joke:3', 'jokes:3', 'news:3', 'sports:3', 'score:2', 'recipe:3', 'movie:3', 'movies:3', 'music:2', 'song:3', 'meaning of life:5', 'president:3', 'election:3', 'bitcoin:3', 'crypto:3', 'stocks:3', 'lottery:3', 'horoscope:3', 'pizza:3', 'bored:2', 'tell me a story:5', 'sing:3', 'poem:3', 'homework:3', 'capital of:4', 'whats the time:4', 'what day is it:4', 'love you:3', 'marry me:4'] }
  ];
  INTENTS.forEach(function (it) { it.k = it.kw.map(parseKw); });

  function scoreIntent(it, tokens, stems, padded, paddedStem) {
    // Each typed word counts once (its best keyword), so synonyms don't stack; phrases add a bonus.
    var s = 0, best = [], n, i;
    for (i = 0; i < tokens.length; i++) best[i] = 0;
    for (n = 0; n < it.k.length; n++) {
      var k = it.k[n];
      if (k.phrase) {
        if (padded.indexOf(' ' + k.text + ' ') > -1 || paddedStem.indexOf(' ' + k.stemPhrase + ' ') > -1) s += k.w;
      } else {
        for (i = 0; i < tokens.length; i++) {
          if (k.w > best[i] && tokenMatches(tokens[i], k)) best[i] = k.w;
        }
      }
    }
    for (i = 0; i < tokens.length; i++) s += best[i];
    return s;
  }

  // Returns { id, topicIds, second } for a typed message
  function understand(text) {
    var n = norm(text);
    if (!n) return { id: 'fallback' };
    var tokens = n.split(' ');
    var stems = tokens.map(stem);
    var padded = ' ' + n + ' ';
    var paddedStem = ' ' + stems.join(' ') + ' ';
    var scored = INTENTS.map(function (it, idx) {
      return { it: it, s: scoreIntent(it, tokens, stems, padded, paddedStem), idx: idx };
    }).filter(function (r) { return r.s > 0; });
    scored.sort(function (a, b) { return b.s - a.s || a.idx - b.idx; });
    var real = scored.filter(function (r) { return r.it.kind === 'topic' || r.it.kind === 'qtype'; });
    var price = 0;
    scored.forEach(function (r) { if (r.it.id === 'pricing') price = r.s; });
    var best = real[0];
    var out = { id: 'fallback' };
    if (price >= 2) {
      if (best && best.s >= 2 && best.it.kind === 'topic') out = { id: best.it.price || best.it.id, top: best };
      else if (best && best.s >= 2 && best.it.kind === 'qtype' && best.s >= price) out = { id: best.it.id, top: best };
      else out = { id: 'pricing' };
    } else if (best && best.s >= 2) {
      out = { id: best.it.id, top: best };
    } else {
      var misc = scored.filter(function (r) { return r.it.kind === 'misc'; })[0];
      if (misc && misc.s >= 2) out = { id: misc.it.id };
    }
    out.dbg = scored.slice(0, 4).map(function (r) { return r.it.id + ':' + r.s; }).join(' ');
    // which service is this about? (used to label the email)
    for (var h = 0; h < real.length; h++) {
      if (real[h].it.hint && real[h].s >= 3) { out.hint = real[h].it.hint; break; }
    }
    // a runner-up worth suggesting
    if (out.top) {
      for (var j = 0; j < real.length; j++) {
        if (real[j] !== out.top && real[j].it.chip && real[j].s >= out.top.s * 0.5 && real[j].s >= 4) { out.second = real[j].it.chip; break; }
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------
     Email hand-off (mailto only; nothing is sent by this script)
     ------------------------------------------------------------------ */
  var state = { topic: '', question: '' };

  function buildMailto(topic, question) {
    var subject = (topic ? topic : 'Website') + ' inquiry from site chat';
    var lines = ['Hi Kavantae,', '', "I'm writing from the chat helper on your website."];
    if (topic) lines.push('', 'Topic: ' + topic);
    lines.push('', 'My question:', question ? question.slice(0, 500) : '', '', 'My name:', '', 'Best way to reach me (email or phone):', '', 'Details (what I need, my city, anything else):', '', '', 'Thanks!');
    var body = lines.join('\r\n');
    return 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  /* ------------------------------------------------------------------
     DOM
     ------------------------------------------------------------------ */
  var launcherText, root, launcher, panel, log, quick, form, input, closeBtn, titleEl, footLink;
  var isOpen = false, welcomed = false, skipFocusReturn = false;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svg(paths, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    if (cls) s.setAttribute('class', cls);
    s.innerHTML = paths; // static, trusted strings only
    return s;
  }
  function resolveHref(h) { return /^(https?:|mailto:)/.test(h) ? h : BASE + h; }

  function addChip(parent, id, cls) {
    var b = el('button', 'kbc-chip' + (cls ? ' ' + cls : ''), CHIP_LABEL[id]);
    b.type = 'button';
    b.setAttribute('data-id', id);
    b.addEventListener('click', function () { chooseChip(id); });
    parent.appendChild(b);
    return b;
  }

  function scrollTo(node, toTop) {
    if (toTop) log.scrollTop = Math.max(0, node.offsetTop - 10);
    else log.scrollTop = log.scrollHeight;
  }

  function addUser(text) {
    var m = el('div', 'kbc-msg kbc-user');
    m.appendChild(el('span', 'kbc-sr', 'You said: '));
    m.appendChild(document.createTextNode(text));
    log.appendChild(m);
    scrollTo(m, false);
  }

  function renderAnswer(key, extra) {
    var a = A[key] || A.fallback;
    var m = el('div', 'kbc-msg kbc-bot');
    m.appendChild(el('span', 'kbc-sr', 'Helper says: '));
    (a.p || []).forEach(function (t) { m.appendChild(el('p', null, t)); });
    if (a.list) {
      var ul = el('ul');
      a.list.forEach(function (t) { ul.appendChild(el('li', null, t)); });
      m.appendChild(ul);
    }
    (a.p2 || []).forEach(function (t) { m.appendChild(el('p', null, t)); });

    var acts = null;
    function actions() { if (!acts) { acts = el('div', 'kbc-actions'); m.appendChild(acts); } return acts; }

    (a.links || []).forEach(function (l) {
      var ln = el('a', 'kbc-act', l.t);
      ln.href = resolveHref(l.h);
      if (l.ext) { ln.target = '_blank'; ln.rel = 'noopener noreferrer'; ln.appendChild(el('span', 'kbc-sr', ' (opens in a new tab)')); }
      else ln.setAttribute('data-internal', '1');
      actions().appendChild(ln);
    });

    if (a.handoff) {
      var topic = a.topic || state.topic;
      var question = state.question;
      var sendBtn = actBtn('Send this to Kavantae', true, function () {
        addUser('Send this to Kavantae');
        reply(function () {
          renderSend({ subject: 'Site chat: ' + (topic ? topic + ' question' : 'Question for Kavantae'), topic: topic, summary: (key === 'book' && state.quote) ? state.quote.text : '', examples: topic === 'Website' || topic === 'Discord server', message: question });
        });
      });
      actions().appendChild(sendBtn);
      var mail = el('a', 'kbc-act', 'Open in my email app');
      mail.href = buildMailto(topic, question);
      mail.setAttribute('data-mailto', '1');
      actions().appendChild(mail);
      var copy = el('button', 'kbc-act', 'Copy email address');
      copy.type = 'button';
      copy.addEventListener('click', function () { copyEmail(copy); });
      actions().appendChild(copy);
      m.appendChild(el('p', 'kbc-note', 'Send it from here, or open your own email app with a message ready to fill in (nothing is sent until you press send). Or write to ' + EMAIL + '.'));
    }

    var follow = (a.follow || []).slice();
    if (extra && follow.indexOf(extra) < 0 && CHIP_LABEL[extra] && extra !== key) follow.push(extra);
    follow = follow.filter(function (id) { return id !== key; });
    if (follow.length) {
      var f = el('div', 'kbc-follow');
      f.setAttribute('role', 'group');
      f.setAttribute('aria-label', 'Related questions');
      follow.forEach(function (id) { addChip(f, id); });
      m.appendChild(f);
    }
    log.appendChild(m);
    scrollTo(m, true);
    updateFootLink();
  }

  function copyEmail(btn) {
    var done = function (ok) {
      btn.textContent = ok ? 'Copied!' : 'Select and copy: ' + EMAIL;
      window.setTimeout(function () { btn.textContent = 'Copy email address'; }, 2500);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(EMAIL).then(function () { done(true); }, function () { done(legacyCopy()); });
        return;
      }
    } catch (e) { /* fall through */ }
    done(legacyCopy());
  }
  function legacyCopy() {
    try {
      var t = document.createElement('textarea');
      t.value = EMAIL; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(t);
      return ok;
    } catch (e) { return false; }
  }

  function updateFootLink() {
    if (footLink) footLink.href = buildMailto(state.topic, state.question);
  }

  function reply(key, extra) {
    var typing = el('div', 'kbc-typing');
    typing.setAttribute('aria-hidden', 'true');
    typing.appendChild(el('i')); typing.appendChild(el('i')); typing.appendChild(el('i'));
    log.appendChild(typing);
    scrollTo(typing, false);
    window.setTimeout(function () {
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      if (typeof key === 'function') key(); else renderAnswer(key, extra);
    }, reduceMotion ? 60 : 380);
  }

  // Quick-reply and follow-up buttons
  function chooseChip(id) {
    addUser(CHIP_LABEL[id]);
    if (id === 'quoteWebsite' || id === 'quoteDiscord') {
      var qk = id === 'quoteWebsite' ? 'website' : 'discord';
      state.topic = qk === 'website' ? 'Website' : 'Discord server'; state.question = '';
      reply(function () { renderBuilder(qk, {}, 'Tick what you need and I will total it up.'); });
      return;
    }
    if (id === 'quoteCreator') { state.topic = 'Creator Help'; state.question = ''; reply(function () { renderCreator(); }); return; }
    if (id === 'quoteVehicle') { state.topic = 'Vehicle Help'; state.question = ''; reply('vehiclePrice'); return; }
    var a = A[id];
    if (a && a.topic) state.topic = a.topic;
    else if (id !== 'book') state.topic = '';
    if (id !== 'book') state.question = '';
    reply(id);
  }

  // Typed questions
  function ask(text) {
    text = text.replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
    if (!text) return;
    addUser(text);
    var r = understand(text);
    var qp = parseQuoteText(text);
    var keepAnswer = !!(r.top && r.top.it.kind === 'qtype' && ['book', 'other', 'menu', 'prepare', 'quote'].indexOf(r.top.it.id) < 0);
    if (!keepAnswer && (qp.hits.length || qp.quoteWords || (qp.ambiguous && qp.anyHits))) {
      state.question = text;
      if (qp.kind) {
        state.topic = qp.kind === 'website' ? 'Website' : 'Discord server';
        var note = qp.hits.length ? 'I picked up: ' + qp.hits.join(', ') + '. Check anything else you want, then tap Get my estimate.' : 'Tick what you need and I will total it up.';
        reply(function () { renderBuilder(qp.kind, qp.sel, note); });
      } else {
        reply('quote');
      }
      return;
    }
    var a = A[r.id] || A.fallback;
    if (a.topic) state.topic = a.topic;
    else if (r.hint) state.topic = r.hint;
    else if (r.id !== 'book') state.topic = '';
    state.question = text;
    reply(r.id, r.second);
  }

  function welcome() {
    if (welcomed) return;
    welcomed = true;
    var m = el('div', 'kbc-msg kbc-bot');
    m.appendChild(el('span', 'kbc-sr', 'Helper says: '));
    m.appendChild(el('p', null, "Hi! I'm the site's automated helper (not a person). Ask me about prices, what each service includes, or how to book. If I can't answer, I'll help you email Kavantae."));
    var chips = el('div', 'kbc-welcome-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Quick questions');
    QUICK.forEach(function (id) { addChip(chips, id); });
    m.appendChild(chips);
    log.appendChild(m);
  }

  /* ------------------------------------------------------------------
     Open / close / focus trap
     ------------------------------------------------------------------ */
  function focusables() {
    return Array.prototype.slice.call(panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), summary'))
      .filter(function (n) { return n.offsetParent !== null || n === document.activeElement; });
  }
  function open() {
    if (isOpen) return;
    isOpen = true;
    welcome();
    panel.hidden = false;
    root.classList.add('is-open');
    updateQuickFade();
    fitViewport();
    queueAvoid();
    launcher.setAttribute('aria-expanded', 'true');
    launcher.setAttribute('aria-label', 'Close chat helper');
    launcherText.textContent = 'Close';
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (coarse) { titleEl.focus(); } else { input.focus(); }
  }
  function close(returnFocus) {
    if (!isOpen) return;
    isOpen = false;
    panel.hidden = true;
    root.classList.remove('is-open');
    fitViewport();
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-label', 'Ask a question (open chat helper)');
    launcherText.textContent = 'Ask a question';
    if (returnFocus !== false) launcher.focus();
    queueAvoid();
  }
  function onKey(e) {
    if (!isOpen) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      // Don't fight an open image preview (it handles its own Escape)
      var lb = document.getElementById('lightbox');
      if (lb && lb.open) return;
      e.preventDefault();
      close(true);
      return;
    }
    if (e.key === 'Tab') {
      var f = focusables();
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1], active = document.activeElement;
      if (!panel.contains(active)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (active === first || active === titleEl)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    }
  }

  // Fade the right edge of the quick-reply bar while more buttons are hidden off to the side
  function updateQuickFade() {
    if (!quick) return;
    var more = quick.scrollLeft + quick.clientWidth < quick.scrollWidth - 4;
    quick.classList.toggle('kbc-more', more);
  }

  /* ------------------------------------------------------------------
     Quote engine (pure functions; prices all come from RATE_CARD)
     ------------------------------------------------------------------ */
  function money(n) { return '$' + Math.round(n); }
  function inList(list, id) { return !!list && list.indexOf(id) > -1; }

  // Price one package with the customer's selections. Never charges for anything the package includes.
  function priceOption(kind, pkgId, sel) {
    var rc = RATE_CARD[kind], pkg = rc.packages[pkgId], ids = Object.keys(rc.addons);
    var r = { pkgId: pkgId, pkgName: pkg.name, base: pkg.price, lines: [{ label: pkg.name, amount: pkg.price }], included: [], custom: [], feasible: true, subtotal: pkg.price };
    ids.forEach(function (id) {
      var def = rc.addons[id], q = sel[id];
      if (!q) return;
      if (def.custom) { r.custom.push(def.label); return; }
      if (def.onlyIn && !inList(def.onlyIn, pkgId)) { r.feasible = false; return; }
      if (inList(def.includedIn, pkgId)) { r.included.push(def.label); return; }
      var n = def.perItem ? +q : 1;
      if (def.perItem && def.max && n > def.max) { r.custom.push(def.overLabel); n = def.max; }
      if (def.perItem && def.includedCount && def.includedCount[pkgId]) {
        var free = Math.min(n, def.includedCount[pkgId]);
        if (free) r.included.push(free + ' ' + def.label.split(' (')[0].toLowerCase() + (free > 1 ? 's' : ''));
        n -= free;
      }
      if (n <= 0) return;
      var amount = Math.round(def.price * n);
      r.lines.push({ label: def.perItem ? def.label + ' (' + n + ' x ' + money(def.price) + ')' : def.label, amount: amount });
      r.subtotal += amount;
    });
    return r;
  }

  // Price every package, pick the cheapest one that can do the job (ties go to the fuller package).
  function computeQuote(kind, sel) {
    sel = sel || {};
    var rc = RATE_CARD[kind], pct = RATE_CARD.rushPercent;
    var opts = Object.keys(rc.packages).map(function (id) { return priceOption(kind, id, sel); }).filter(function (o) { return o.feasible; });
    opts.forEach(function (o) { o.rush = sel.rush ? Math.round(o.subtotal * pct / 100) : 0; o.total = o.subtotal + o.rush; });
    var best = opts[0];
    opts.forEach(function (o) { if (o.total <= best.total) best = o; });   // ties -> later (fuller) package
    var alt = null;
    opts.forEach(function (o) { if (o !== best && (!alt || o.total < alt.total)) alt = o; });
    var allIds = Object.keys(rc.packages), note = '';
    if (opts.length < allIds.length) {
      note = best.pkgName + ' is the package that includes what you asked for.';
    } else if (alt && allIds.indexOf(best.pkgId) > allIds.indexOf(alt.pkgId) && best.total <= alt.total) {
      note = 'With your add-ons, ' + best.pkgName + ' works out ' + (best.total < alt.total ? 'cheaper' : 'the same price') + ' than ' + alt.pkgName + ' (' + money(alt.total) + '), and it already includes more.';
    }
    return {
      kind: kind, pkgId: best.pkgId, pkgName: best.pkgName, summary: rc.packages[best.pkgId].summary,
      lines: best.lines, included: best.included, custom: best.custom, subtotal: best.subtotal,
      rushAmt: best.rush, rushPercent: pct, total: best.total,
      alt: alt ? { name: alt.pkgName, total: alt.total } : null, note: note, sel: sel
    };
  }

  function quoteToText(q) {
    var out = [(q.kind === 'website' ? 'Website' : 'Discord server') + ' estimate'];
    q.lines.forEach(function (l) { out.push('- ' + l.label + ': ' + money(l.amount)); });
    if (q.rushAmt) out.push('- Rush delivery (+' + q.rushPercent + '%): ' + money(q.rushAmt));
    q.custom.forEach(function (c) { out.push('- ' + c + ': custom quote (Kavantae to price by email)'); });
    if (q.included.length) out.push('Already included, no extra charge: ' + q.included.join(', '));
    out.push('Estimated total: ' + money(q.total) + (q.custom.length ? ' plus custom quote items' : '') + ' (final price confirmed by email)');
    return out.join('\n');
  }

  /* ---- Free-text detection for the quote builder ("5 pages", "online store", "need a logo") ---- */
  var WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  function parseQuoteText(text) {
    var n = norm(text).replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g, function (w) { return WORDNUM[w]; });
    var webWord = /\b(web ?sites?|web ?pages?|landing page|home ?page|my site|a site|online store|e ?commerce)\b/.test(n);
    var disWord = /\bdiscord\b/.test(n);
    var web = {}, dis = {}, m, webHits = [], disHits = [];
    function w(key, label, re) { if (re.test(n)) { web[key] = true; webHits.push(label); } }
    function d(key, label, re) { if (re.test(n)) { dis[key] = true; disHits.push(label); } }
    // website
    m = /(\d+) pages?\b/.exec(n);
    if (m && +m[1] > 1) { web.page = Math.min(+m[1], 99) - 1; webHits.push(m[1] + ' pages'); }
    w('gallery', 'photo gallery', /\b(gallery|photos|pictures|portfolio)\b/);
    w('menu', 'menu or price list', /\b(menu|price list|pricing list|price sheet)\b/);
    w('form', 'contact or booking form', /\b(contact form|booking form|online booking|book online|appointment form|inquiry form|order form|sign up form)\b/);
    w('graphics', 'social media graphics', /\b(social media graphics|social graphics|graphics)\b/);
    w('copy', 'copywriting help', /\b(copywriting|copy writing|content writing|help writing|help with the writing|write the text|write my text|write the copy|write the content)\b/);
    w('domain', 'domain hookup', /\b(domain|url)\b/);
    w('qr', 'QR code', /\bqr\b/);
    w('store', 'online store / payments', /\b(online store|online shop|web ?shop|e ?commerce|sell products|sell online|sell things|sell items|shopping cart|checkout|accept payments|take payments|accept cards)\b/);
    // discord
    m = /(\d+) channels?\b/.exec(n);
    if (m) { var sets = Math.max(0, Math.ceil(+m[1] / RATE_CARD.channelsPerSet) - 1); if (sets) { dis.channels = Math.min(sets, 99); disHits.push(m[1] + ' channels'); } }
    var botCount = 0, bm = /(\d+) bots?\b/.exec(n);
    if (bm) botCount = +bm[1];
    var named = 0;
    ['moderation|automod|mod bot', 'leveling|levelling|levels|xp|rank', 'music', 'giveaway', 'logging|logs', 'polls?', 'verification|verify', 'reaction roles?'].forEach(function (k) { if (new RegExp('\\b(' + k + ')\\b').test(n)) named += 1; });
    if (Math.max(botCount, named)) { dis.bots = Math.max(botCount, named); disHits.push(dis.bots + ' bot' + (dis.bots > 1 ? 's' : '')); }
    d('roles', 'roles and permissions', /\b(roles?|permissions?)\b/);
    d('rolesExtra', 'extra custom roles', /\b(custom roles?|extra roles|lots of roles|many roles|reaction roles?)\b/);
    d('welcome', 'welcome flow', /\b(welcome|onboarding)\b/);
    d('tickets', 'ticket system', /\b(tickets?|support system|help desk)\b/);
    d('brand', 'server icon and banner', /\b(server icon|icon|server banner|banner|branding)\b/);
    d('emoji', 'custom emoji', /\b(emojis?|emoji pack|stickers?)\b/);
    // shared
    var shared = {}, sharedHits = [];
    if (/\blogos?\b/.test(n)) { shared.logo = true; sharedHits.push('simple logo'); }
    if (/\b(rush|asap|urgent|urgently|this week|under a week|within a week|less than a week|couple days|few days|by tomorrow)\b/.test(n)) { shared.rush = true; sharedHits.push('rush delivery'); }
    var quoteWords = /\b(quote|estimate|ballpark|total|cost me|what would it cost|how much would|how much will)\b/.test(n);

    var kind = '', ambiguous = false;
    if (webWord && disWord) ambiguous = true;
    else if (disWord) kind = 'discord';
    else if (webWord) kind = 'website';
    else if (webHits.length && !disHits.length) kind = 'website';
    else if (disHits.length && !webHits.length) kind = 'discord';
    else if (webHits.length || disHits.length) ambiguous = true;
    else if (sharedHits.length) ambiguous = true;
    var sel = {}, hits = [];
    if (kind === 'website') {
      Object.keys(web).forEach(function (k) { sel[k] = web[k]; });
      if (shared.logo) sel.logo = true;
      hits = webHits.concat(sharedHits);
    } else if (kind === 'discord') {
      Object.keys(dis).forEach(function (k) { sel[k] = dis[k]; });
      if (shared.logo) { sel.brand = true; sharedHits[0] = 'server icon and banner'; }
      hits = disHits.concat(sharedHits);
    }
    if (shared.rush) sel.rush = true;
    // de-duplicate labels
    hits = hits.filter(function (h, i) { return hits.indexOf(h) === i; });
    return { kind: kind, sel: sel, hits: hits, quoteWords: quoteWords, ambiguous: ambiguous, anyHits: webHits.length + disHits.length + sharedHits.length };
  }


  /* ------------------------------------------------------------------
     Quote builder + "Send this to Kavantae" (cards inside the chat)
     ------------------------------------------------------------------ */
  var uid = 0;
  function nextId(prefix) { uid += 1; return 'kbc-' + prefix + '-' + uid; }

  function botBubble(wide) {
    var m = el('div', 'kbc-msg kbc-bot' + (wide ? ' kbc-wide' : ''));
    m.appendChild(el('span', 'kbc-sr', 'Helper says: '));
    return m;
  }
  function pushBot(m, focusEl) {
    log.appendChild(m);
    scrollTo(m, true);
    if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { focusEl.focus(); } scrollTo(m, true); }
  }
  function checkRow(parent, name, text, checked) {
    var row = el('label', 'kbc-check');
    var cb = el('input'); cb.type = 'checkbox'; cb.name = name; cb.checked = !!checked;
    row.appendChild(cb); row.appendChild(el('span', null, text));
    parent.appendChild(row);
    return cb;
  }
  function selectRow(parent, name, text, options, value) {
    var row = el('label', 'kbc-field');
    row.appendChild(el('span', 'kbc-field-label', text));
    var sel = el('select', 'kbc-select'); sel.name = name;
    options.forEach(function (o) {
      var op = el('option', null, o[1]); op.value = String(o[0]);
      if (String(o[0]) === String(value)) op.selected = true;
      sel.appendChild(op);
    });
    row.appendChild(sel); parent.appendChild(row);
    return sel;
  }
  function textRow(parent, name, text, o) {
    o = o || {};
    var id = nextId('f');
    var row = el('div', 'kbc-field');
    var lab = el('label', 'kbc-field-label', text); lab.setAttribute('for', id);
    var inp = el(o.multiline ? 'textarea' : 'input', o.multiline ? 'kbc-textarea' : 'kbc-text');
    inp.id = id; inp.name = name;
    if (!o.multiline) inp.type = o.type || 'text';
    if (o.rows) inp.rows = o.rows;
    if (o.max) inp.maxLength = o.max;
    if (o.auto) inp.setAttribute('autocomplete', o.auto);
    if (o.placeholder) inp.placeholder = o.placeholder;
    if (o.inputmode) inp.setAttribute('inputmode', o.inputmode);
    if (o.value) inp.value = o.value;
    if (o.required) inp.setAttribute('aria-required', 'true');
    row.appendChild(lab); row.appendChild(inp);
    if (o.hint) { var h = el('span', 'kbc-hint', o.hint); h.id = id + '-h'; inp.setAttribute('aria-describedby', h.id); row.appendChild(h); }
    parent.appendChild(row);
    return inp;
  }
  function actBtn(label, primary, onClick) {
    var b = el('button', 'kbc-act' + (primary ? ' kbc-act-primary' : ''), label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  var BUILD_UI = {
    website: { title: 'Website quote', selects: ['page'], flags: ['gallery', 'menu', 'form', 'logo', 'graphics', 'copy', 'domain', 'qr', 'store'], noun: 'website' },
    discord: { title: 'Discord server quote', selects: ['channels', 'bots'], flags: ['roles', 'rolesExtra', 'welcome', 'tickets', 'brand', 'emoji'], noun: 'Discord server' }
  };
  var EXAMPLES_LINE = 'Got examples of what you like? You can add them when you send this to Kavantae.';

  function addonHint(kind, id) {
    var def = RATE_CARD[kind].addons[id], pk = RATE_CARD[kind].packages, bits = [];
    if (def.custom) return 'custom quote';
    if (def.price) bits.push('+' + money(def.price) + (def.perItem ? ' each' : ''));
    var inc = (def.includedIn || []).map(function (pid) { return pk[pid].name; });
    if (def.onlyIn) bits.push(def.onlyIn.map(function (pid) { return pk[pid].name; }).join(' / ') + ' only');
    else if (inc.length) bits.push('included in ' + inc.join(' / '));
    return bits.join(', ');
  }

  function renderBuilder(kind, sel, note) {
    sel = sel || {};
    var rc = RATE_CARD[kind], ui = BUILD_UI[kind];
    var m = botBubble(true);
    if (note) m.appendChild(el('p', null, note));
    var form = el('form', 'kbc-card');
    var title = el('p', 'kbc-card-title', ui.title); title.tabIndex = -1;
    form.appendChild(title);
    var pk = rc.packages, ids = Object.keys(pk);
    form.appendChild(el('p', 'kbc-hint', 'Packages: ' + ids.map(function (i) { return pk[i].name + ' ' + money(pk[i].price); }).join(', ') + '. I pick the best-value one for you.'));
    var sels = {};
    ui.selects.forEach(function (id) {
      var def = rc.addons[id], opts = [], i;
      if (id === 'page') {
        for (i = 1; i <= def.max + 1; i++) opts.push([i, i === 1 ? '1 page (included)' : i + ' pages (+' + money((i - 1) * def.price) + ')']);
        opts.push([99, 'More than ' + (def.max + 1) + ' (custom quote)']);
        sels[id] = selectRow(form, id, 'How many pages in total?', opts, (sel.page || 0) + 1);
      } else if (id === 'channels') {
        for (i = 0; i <= def.max; i++) opts.push([i, i === 0 ? 'About ' + RATE_CARD.channelsPerSet + ' or fewer (included)' : 'About ' + (RATE_CARD.channelsPerSet * (i + 1)) + ' (+' + money(i * def.price) + ')']);
        opts.push([99, 'More than ' + (RATE_CARD.channelsPerSet * (def.max + 1)) + ' (custom quote)']);
        sels[id] = selectRow(form, id, 'How many channels?', opts, sel.channels || 0);
      } else if (id === 'bots') {
        for (i = 0; i <= def.max; i++) opts.push([i, i === 0 ? 'None' : String(i)]);
        opts.push([99, 'More than ' + def.max + ' (custom quote)']);
        sels[id] = selectRow(form, id, 'Bot setups (' + money(def.price) + ' each, some included in ' + pk.full.name + ')', opts, sel.bots || 0);
      }
    });
    var fs = el('fieldset', 'kbc-set');
    fs.appendChild(el('legend', null, 'Add-ons (tick what you want)'));
    var cbs = {};
    ui.flags.forEach(function (id) { cbs[id] = checkRow(fs, id, rc.addons[id].label + ' (' + addonHint(kind, id) + ')', sel[id]); });
    cbs.rush = checkRow(fs, 'rush', 'Rush: ready in under 1 week (+' + RATE_CARD.rushPercent + '%)', sel.rush);
    form.appendChild(fs);
    form.appendChild(el('p', 'kbc-hint', EXAMPLES_LINE));
    var go = el('button', 'kbc-act kbc-act-primary kbc-block', 'Get my estimate'); go.type = 'submit';
    form.appendChild(go);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var out = {};
      Object.keys(sels).forEach(function (id) {
        var v = +sels[id].value;
        out[id] = id === 'page' ? (v === 99 ? 99 : Math.max(0, v - 1)) : v;
      });
      Object.keys(cbs).forEach(function (id) { if (cbs[id].checked) out[id] = true; });
      addUser('Get my estimate');
      var q = computeQuote(kind, out);
      state.quote = { kind: kind, q: q, text: quoteToText(q) };
      state.topic = kind === 'website' ? 'Website' : 'Discord server';
      reply(function () { renderQuoteResult(q); });
    });
    m.appendChild(form);
    pushBot(m, title);
  }

  function renderQuoteResult(q) {
    var m = botBubble(false);
    m.appendChild(el('p', null, 'Here is your ' + BUILD_UI[q.kind].noun + ' estimate:'));
    var ul = el('ul');
    q.lines.forEach(function (l) { ul.appendChild(el('li', null, l.label + ': ' + money(l.amount))); });
    if (q.rushAmt) ul.appendChild(el('li', null, 'Rush delivery (+' + q.rushPercent + '%): ' + money(q.rushAmt)));
    q.custom.forEach(function (c) { ul.appendChild(el('li', null, c + ': custom quote, Kavantae will email you a price')); });
    m.appendChild(ul);
    var tot = el('p', 'kbc-total');
    tot.appendChild(el('strong', null, 'Estimated total: ' + money(q.total)));
    tot.appendChild(document.createTextNode(' (final price confirmed by email)'));
    m.appendChild(tot);
    if (q.custom.length) m.appendChild(el('p', null, 'This total does not include the custom-quote items above.'));
    m.appendChild(el('p', null, q.pkgName + ' includes ' + q.summary + '.'));
    if (q.included.length) m.appendChild(el('p', null, 'No extra charge for what the package already includes: ' + q.included.join(', ') + '.'));
    if (q.note) m.appendChild(el('p', null, q.note));
    m.appendChild(el('p', null, EXAMPLES_LINE));
    var acts = el('div', 'kbc-actions');
    acts.appendChild(actBtn('Send this to Kavantae', true, function () {
      addUser('Send this to Kavantae');
      reply(function () {
        renderSend({ subject: 'Site chat: ' + (q.kind === 'website' ? 'Website' : 'Discord server') + ' quote request', topic: BUILD_UI[q.kind].noun, summary: state.quote.text, examples: true, message: '' });
      });
    }));
    acts.appendChild(actBtn('Change my choices', false, function () {
      addUser('Change my choices');
      reply(function () { renderBuilder(q.kind, q.sel); });
    }));
    m.appendChild(acts);
    pushBot(m, null);
  }

  /* ---- Creator Help: no estimate, just gather details and pass them on ---- */
  function renderCreator() {
    var m = botBubble(true);
    m.appendChild(el('p', null, "Creator Help is custom packages, so there's no fixed estimate. Tell me a little about your content and I'll pass it to Kavantae, who'll suggest a package with pricing up front."));
    var form = el('form', 'kbc-card');
    var title = el('p', 'kbc-card-title', 'Creator Help details'); title.tabIndex = -1;
    form.appendChild(title);
    var ct = textRow(form, 'content', 'What type of content do you make?', { max: 120, placeholder: 'e.g. short videos, streams, art, music' });
    var fp = el('fieldset', 'kbc-set'); fp.appendChild(el('legend', null, 'Where do you post?'));
    var plats = ['TikTok', 'X', 'Facebook', 'YouTube', 'Discord', 'Other'], pcb = [];
    plats.forEach(function (t) { pcb.push([t, checkRow(fp, 'plat', t, false)]); });
    form.appendChild(fp);
    var fv = el('fieldset', 'kbc-set'); fv.appendChild(el('legend', null, 'Which services would you like?'));
    var svcs = ['Content ideas and planning', 'Promotion and posting', 'Creator assistant help', 'AI-powered extras (thumbnails, graphics, edits)'], scb = [];
    svcs.forEach(function (t) { scb.push([t, checkRow(fv, 'svc', t, false)]); });
    form.appendChild(fv);
    var bd = textRow(form, 'budget', 'Rough budget (optional)', { max: 60, placeholder: 'e.g. about $100 a month' });
    var err = el('p', 'kbc-error'); err.setAttribute('role', 'alert'); form.appendChild(err);
    var go = el('button', 'kbc-act kbc-act-primary kbc-block', 'Continue'); go.type = 'submit'; form.appendChild(go);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var content = ct.value.trim();
      var plat = pcb.filter(function (x) { return x[1].checked; }).map(function (x) { return x[0]; });
      var svc = scb.filter(function (x) { return x[1].checked; }).map(function (x) { return x[0]; });
      if (!content && !svc.length) { err.textContent = 'Please tell me what you make or tick a service.'; ct.focus(); return; }
      err.textContent = '';
      var lines = ['Creator Help details', '- Content type: ' + (content || 'not given'), '- Platforms: ' + (plat.join(', ') || 'not given'), '- Services wanted: ' + (svc.join(', ') || 'not given'), '- Budget: ' + (bd.value.trim() || 'not given')];
      state.quote = { kind: 'creator', text: lines.join('\n') };
      state.topic = 'Creator Help';
      addUser('Continue');
      reply(function () {
        var r = botBubble(false);
        r.appendChild(el('p', null, "Thanks! Here's what I'll pass on to Kavantae:"));
        var ul = el('ul'); lines.slice(1).forEach(function (l) { ul.appendChild(el('li', null, l.slice(2))); }); r.appendChild(ul);
        r.appendChild(el('p', null, 'No estimate for Creator Help: packages are custom, and he will suggest one with pricing up front.'));
        var acts = el('div', 'kbc-actions');
        acts.appendChild(actBtn('Send this to Kavantae', true, function () {
          addUser('Send this to Kavantae');
          reply(function () { renderSend({ subject: 'Site chat: Creator Help inquiry', topic: 'Creator Help', summary: state.quote.text, examples: false, message: '' }); });
        }));
        r.appendChild(acts);
        pushBot(r, null);
      });
    });
    m.appendChild(form);
    pushBot(m, title);
  }

  /* ---- Send form (FormSubmit ajax, with a mailto fallback) ---- */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function buildFallbackMailto(ctx, v) {
    var lines = ['Hi Kavantae,', '', "I'm writing from the chat helper on your website.", ''];
    if (ctx.summary) lines.push(ctx.summary, '');
    lines.push('Name: ' + (v.name || ''), 'Reply email: ' + (v.email || ''), 'Phone: ' + (v.phone || ''), '', 'Message:', v.message || '');
    if (v.links) lines.push('', 'Design example links:', v.links);
    lines.push('', 'Thanks!');
    return 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(ctx.subject) + '&body=' + encodeURIComponent(lines.join('\r\n').slice(0, 1800));
  }

  var MAX_FILES = 3, MAX_FILE_BYTES = 5 * 1048576, MAX_TOTAL_BYTES = 10 * 1048576;   // FormSubmit: all files together must not exceed 10 MB
  var FILE_TYPES = { 'image/png': 1, 'image/jpeg': 1, 'image/webp': 1, 'image/gif': 1, 'application/pdf': 1 };
  function fmtSize(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function fileProblem(f) {
    var ext = (f.name.split('.').pop() || '').toLowerCase();
    var typeOk = FILE_TYPES[f.type] || (!f.type && /^(png|jpe?g|webp|gif|pdf)$/.test(ext));
    if (!typeOk || /^(svg)$/.test(ext)) return '"' + f.name + '" is not an image or PDF, so it was not added.';
    if (f.size > MAX_FILE_BYTES) return '"' + f.name + '" is ' + fmtSize(f.size) + ', over the 5 MB limit, so it was not added.';
    if (!f.size) return '"' + f.name + '" is empty, so it was not added.';
    return '';
  }
  function returnUrl() {
    var u = new URL(location.href);
    u.hash = ''; u.searchParams.set('sent', '1');
    return u.href;
  }
  // Builds and submits a real multipart form (page navigates to FormSubmit, which returns to this page with ?sent=1)
  function submitWithFiles(ctx, v, files, payload) {
    try {
      if (typeof DataTransfer !== 'function') return false;
      var f = document.createElement('form');
      f.method = 'POST'; f.enctype = 'multipart/form-data'; f.action = RATE_CARD.formPostEndpoint;
      f.hidden = true; f.setAttribute('aria-hidden', 'true');
      function add(name, value) { var i = document.createElement('input'); i.type = 'hidden'; i.name = name; i.value = value; f.appendChild(i); }
      Object.keys(payload).forEach(function (k) { if (k !== '_honey') add(k, payload[k]); });
      add('_honey', '');
      add('_next', returnUrl());
      files.forEach(function (file) {
        var inp = document.createElement('input'); inp.type = 'file'; inp.name = 'attachment';
        var dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files;
        if (!inp.files || inp.files.length !== 1) throw new Error('files');
        f.appendChild(inp);
      });
      document.body.appendChild(f);
      f.submit();
      return true;
    } catch (e) { return false; }
  }

  function renderSend(ctx) {
    var m = botBubble(true);
    m.appendChild(el('p', null, "Almost done. Add your details and I'll send this to Kavantae. He'll reply to the email you give."));
    var form = el('form', 'kbc-card');
    form.noValidate = true;
    var title = el('p', 'kbc-card-title', 'Send this to Kavantae'); title.tabIndex = -1;
    form.appendChild(title);
    if (ctx.summary) {
      var det = el('details', 'kbc-summary');
      det.appendChild(el('summary', null, 'What will be sent'));
      det.appendChild(el('pre', null, ctx.summary));
      form.appendChild(det);
    }
    var nm = textRow(form, 'name', 'Your name (required)', { max: 80, auto: 'name', required: true });
    var em = textRow(form, 'email', 'Your email for the reply (required)', { type: 'email', max: 120, auto: 'email', required: true });
    var ph = textRow(form, 'phone', 'Phone (optional)', { type: 'tel', max: 30, auto: 'tel', inputmode: 'tel' });
    var ms = textRow(form, 'message', ctx.summary ? 'Anything to add? (optional)' : 'Your message (required)', { multiline: true, rows: 3, max: 1500, value: ctx.message || '' });
    var lk = null;
    if (ctx.examples) {
      lk = textRow(form, 'links', 'Design examples: links (optional)', { multiline: true, rows: 2, max: 600, placeholder: 'Sites or Discord servers you like, or a Google Drive / Imgur link', hint: 'Or attach up to 3 files below (images or PDF, 5 MB each).' });
    }
    var files = [], fileInput = null, chips = null, fileErr = null;
    if (ctx.examples) {
      var fw = el('div', 'kbc-field kbc-files');
      var fid = nextId('f');
      var flab = el('label', 'kbc-field-label', 'Design examples: attach files (optional)'); flab.setAttribute('for', fid);
      fileInput = el('input', 'kbc-file'); fileInput.type = 'file'; fileInput.id = fid; fileInput.multiple = true;
      fileInput.accept = 'image/png,image/jpeg,image/webp,image/gif,application/pdf,.pdf';
      var fhint = el('span', 'kbc-hint', 'Up to ' + MAX_FILES + ' files, images or PDF, ' + (MAX_FILE_BYTES / 1048576) + ' MB each and ' + (MAX_TOTAL_BYTES / 1048576) + ' MB in total.');
      fhint.id = fid + '-h'; fileInput.setAttribute('aria-describedby', fhint.id);
      chips = el('ul', 'kbc-chips'); chips.setAttribute('aria-label', 'Attached files');
      fileErr = el('p', 'kbc-error'); fileErr.setAttribute('role', 'alert');
      fw.appendChild(flab); fw.appendChild(fileInput); fw.appendChild(fhint); fw.appendChild(chips); fw.appendChild(fileErr);
      form.appendChild(fw);
      fileInput.addEventListener('change', function () {
        var picked = Array.prototype.slice.call(fileInput.files || []);
        var problems = [];
        picked.forEach(function (f) {
          var why = fileProblem(f);
          if (why) { problems.push(why); return; }
          if (files.some(function (x) { return x.name === f.name && x.size === f.size && x.lastModified === f.lastModified; })) return;
          if (files.length >= MAX_FILES) { problems.push('You can attach up to ' + MAX_FILES + ' files, so "' + f.name + '" was not added.'); return; }
          var total = files.reduce(function (s, x) { return s + x.size; }, f.size);
          if (total > MAX_TOTAL_BYTES) { problems.push('"' + f.name + '" would go over the ' + (MAX_TOTAL_BYTES / 1048576) + ' MB total, so it was not added. Send it as a link instead.'); return; }
          files.push(f);
        });
        fileInput.value = '';
        fileErr.textContent = problems.join(' ');
        renderChips();
      });
    }
    function renderChips() {
      chips.textContent = '';
      files.forEach(function (f, i) {
        var li = el('li', 'kbc-filechip');
        li.appendChild(el('span', 'kbc-filechip-name', f.name));
        li.appendChild(el('span', 'kbc-filechip-size', fmtSize(f.size)));
        var rm = el('button', 'kbc-filechip-x', '\u00d7'); rm.type = 'button';
        rm.setAttribute('aria-label', 'Remove ' + f.name);
        rm.addEventListener('click', function () {
          files.splice(i, 1); fileErr.textContent = ''; renderChips();
          var nx = chips.querySelectorAll('button')[Math.min(i, files.length - 1)];
          (nx || fileInput).focus();
        });
        li.appendChild(rm); chips.appendChild(li);
      });
      chips.hidden = !files.length;
    }
    if (chips) chips.hidden = true;

    var trap = el('div', 'kbc-trap'); trap.setAttribute('aria-hidden', 'true');
    var hp = el('input'); hp.type = 'text'; hp.name = '_honey'; hp.tabIndex = -1; hp.setAttribute('autocomplete', 'off');
    trap.appendChild(hp); form.appendChild(trap);
    form.appendChild(el('p', 'kbc-hint', 'Sending shares your name, email, phone, message, design example links and attached files with Kavantae through FormSubmit, a free form service. Nothing else is collected.'));
    var err = el('p', 'kbc-error'); err.setAttribute('role', 'alert'); form.appendChild(err);
    var go = el('button', 'kbc-act kbc-act-primary kbc-block', 'Send to Kavantae'); go.type = 'submit';
    form.appendChild(go);
    var fb = el('div', 'kbc-actions'); fb.hidden = true; form.appendChild(fb);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = { name: nm.value.trim(), email: em.value.trim(), phone: ph.value.trim(), message: ms.value.trim(), links: lk ? lk.value.trim() : '' };
      [nm, em, ms].forEach(function (f) { f.removeAttribute('aria-invalid'); });
      var bad = null, msg = '';
      if (!v.name) { bad = nm; msg = 'Please enter your name.'; }
      else if (!EMAIL_RE.test(v.email)) { bad = em; msg = v.email ? 'That email address does not look right. Please check it.' : 'Please enter your email so Kavantae can reply.'; }
      else if (!ctx.summary && !v.message) { bad = ms; msg = 'Please type your message.'; }
      if (bad) { err.textContent = msg; bad.setAttribute('aria-invalid', 'true'); bad.focus(); return; }
      err.textContent = '';
      if (hp.value) { showSent(form, m, v); return; }      // bot filled the honeypot: pretend it worked, send nothing
      var payload = { name: v.name, email: v.email, phone: v.phone || 'not given', message: v.message || 'not given' };
      if (ctx.summary) payload['Estimate and choices'] = ctx.summary;
      if (lk) payload['Design example links'] = v.links || 'none';
      payload._subject = ctx.subject; payload._template = 'table'; payload._honey = '';
      if (files.length) {                       // files attached: ordinary multipart POST (FormSubmit only accepts uploads this way)
        go.disabled = true; go.textContent = 'Sending...';
        if (!submitWithFiles(ctx, v, files, payload)) {
          go.disabled = false; go.textContent = 'Send to Kavantae';
          fileErr.textContent = 'Sorry, this browser could not attach the files. Please remove them and add a link instead, or email Kavantae directly.';
        }
        return;
      }
      go.disabled = true; go.textContent = 'Sending...'; fb.hidden = true;
      sendForm(payload).then(function () { showSent(form, m, v); }, function () {
        go.disabled = false; go.textContent = 'Try sending again';
        err.textContent = "Sorry, that didn't go through. You can try again, or send it from your own email app instead:";
        fb.textContent = '';
        var ml = el('a', 'kbc-act kbc-act-primary', 'Open in my email app'); ml.href = buildFallbackMailto(ctx, v); ml.setAttribute('data-mailto', '1'); fb.appendChild(ml);
        var cp = el('button', 'kbc-act', 'Copy email address'); cp.type = 'button'; cp.addEventListener('click', function () { copyEmail(cp); }); fb.appendChild(cp);
        fb.hidden = false;
      });
    });
    m.appendChild(form);
    pushBot(m, title);
  }

  function sendForm(payload) {
    return new Promise(function (resolve, reject) {
      if (typeof fetch !== 'function') { reject(new Error('no fetch')); return; }
      var ctl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = window.setTimeout(function () { if (ctl) ctl.abort(); reject(new Error('timeout')); }, 15000);
      fetch(RATE_CARD.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctl ? ctl.signal : undefined
      }).then(function (r) {
        return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: r.ok, j: {} }; });
      }).then(function (res) {
        window.clearTimeout(timer);
        var good = res.ok && (res.j.success === true || res.j.success === 'true');
        if (good) resolve(res.j); else reject(new Error('rejected'));
      }, function (err) { window.clearTimeout(timer); reject(err); });
    });
  }

  function showSent(form, holder, v) {
    var done = el('div', 'kbc-done');
    done.setAttribute('role', 'status');
    done.appendChild(el('p', 'kbc-card-title', 'Sent! Thank you, ' + v.name + '.'));
    done.appendChild(el('p', null, 'Kavantae got your message and will reply to ' + v.email + '.'));
    done.tabIndex = -1;
    var intro = holder.querySelector('p');
    if (intro && intro.parentNode === holder) holder.removeChild(intro);
    form.parentNode.replaceChild(done, form);
    scrollTo(holder, true);
    try { done.focus({ preventScroll: true }); } catch (e) { done.focus(); }
  }


  // On phones, keep the panel above the on-screen keyboard
  function fitViewport() {
    if (!panel) return;
    var vv = window.visualViewport;
    var small = window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
    if (!isOpen || !vv || !small) { panel.style.removeProperty('bottom'); panel.style.removeProperty('max-height'); return; }
    var keyboard = window.innerHeight - vv.height - vv.offsetTop;
    if (keyboard > 80) {
      panel.style.bottom = (keyboard + 8) + 'px';
      panel.style.maxHeight = Math.max(240, vv.height - 16) + 'px';
    } else {
      panel.style.removeProperty('bottom'); panel.style.removeProperty('max-height');
    }
  }

  function build() {
    root = el('div', 'kbc-root');
    root.setAttribute('data-kb-chat', '');

    launcher = el('button', 'kbc-launcher');
    launcher.type = 'button';
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-controls', 'kbc-panel');
    launcher.setAttribute('aria-label', 'Ask a question (open chat helper)');
    launcher.appendChild(svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>', 'kbc-ico-chat'));
    launcher.appendChild(svg('<path d="M6 6l12 12M18 6L6 18"/>', 'kbc-ico-x'));
    launcherText = el('span', 'kbc-launcher-text', 'Ask a question');
    launcher.appendChild(launcherText);
    launcher.addEventListener('click', function () { if (isOpen) close(true); else open(); });

    panel = el('section', 'kbc-panel');
    panel.id = 'kbc-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'kbc-title');

    var head = el('div', 'kbc-head');
    head.appendChild(el('span', 'kbc-mark', 'KB'));
    var ht = el('div', 'kbc-head-text');
    titleEl = el('h2', 'kbc-title', 'Ask a question');
    titleEl.id = 'kbc-title';
    titleEl.tabIndex = -1;
    ht.appendChild(titleEl);
    ht.appendChild(el('p', 'kbc-sub', 'Automated helper, not a person'));
    head.appendChild(ht);
    closeBtn = el('button', 'kbc-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close chat helper');
    closeBtn.appendChild(svg('<path d="M6 6l12 12M18 6L6 18"/>'));
    closeBtn.addEventListener('click', function () { close(true); });
    head.appendChild(closeBtn);
    panel.appendChild(head);

    log = el('div', 'kbc-log');
    log.setAttribute('role', 'log');
    log.setAttribute('aria-live', 'polite');
    log.setAttribute('aria-label', 'Chat conversation');
    log.tabIndex = 0;
    panel.appendChild(log);

    quick = el('div', 'kbc-quick');
    quick.setAttribute('role', 'group');
    quick.setAttribute('aria-label', 'Quick replies');
    QUICK.forEach(function (id) { addChip(quick, id); });
    panel.appendChild(quick);
    quick.addEventListener('scroll', updateQuickFade, { passive: true });
    window.addEventListener('resize', updateQuickFade);

    form = el('form', 'kbc-form');
    form.setAttribute('autocomplete', 'off');
    input = el('input', 'kbc-input');
    input.type = 'text';
    input.name = 'kbc-question';
    input.maxLength = MAX_LEN;
    input.placeholder = 'Type your question';
    input.setAttribute('aria-label', 'Type your question');
    input.setAttribute('enterkeyhint', 'send');
    input.setAttribute('autocapitalize', 'sentences');
    form.appendChild(input);
    var send = el('button', 'kbc-send');
    send.type = 'submit';
    send.setAttribute('aria-label', 'Send question');
    send.appendChild(svg('<path d="M5 12h14M13 6l6 6-6 6"/>'));
    form.appendChild(send);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = input.value;
      input.value = '';
      ask(v);
      input.focus();
    });
    panel.appendChild(form);

    var foot = el('p', 'kbc-foot');
    foot.appendChild(document.createTextNode('Runs in your browser. Nothing is sent unless you choose to send it to Kavantae. Prefer email? '));
    footLink = el('a', null, EMAIL);
    footLink.href = buildMailto('', '');
    foot.appendChild(footLink);
    panel.appendChild(foot);

    panel.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[data-internal]') : null;
      if (a) { close(false); }
    });

    root.appendChild(panel);
    root.appendChild(launcher);
    document.body.appendChild(root);
    document.documentElement.classList.add('kbc-on');
    window.addEventListener('scroll', queueAvoid, { passive: true });
    window.addEventListener('resize', queueAvoid);
    window.addEventListener('load', queueAvoid);
    document.addEventListener('transitionend', queueAvoid, true);
    document.addEventListener('animationend', queueAvoid, true);
    if (window.MutationObserver) new MutationObserver(function () { avoidDirty = true; queueAvoid(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open', 'aria-expanded'] });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueAvoid);
    queueAvoid();
    document.addEventListener('keydown', onKey);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', fitViewport);
      window.visualViewport.addEventListener('scroll', fitViewport);
    }
  }


  /* ------------------------------------------------------------------
     Keep the launcher off page controls: while the chat is closed, lift it
     up the right edge just enough that it does not cover any link, button
     or field. It returns to the corner as soon as the corner is clear.
     ------------------------------------------------------------------ */
  var AVOID_SEL = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, label, [tabindex]:not([tabindex="-1"]), [role="button"], [role="link"], [contenteditable="true"]';
  var AVOID_GAP = 8, lift = 0, avoidQueued = false, avoidEls = null, avoidDirty = true;
  function avoidables() {
    if (avoidDirty || !avoidEls) {
      avoidEls = Array.prototype.filter.call(document.querySelectorAll(AVOID_SEL), function (e) { return !e.closest('.kbc-root') && !e.closest('dialog'); });
      avoidDirty = false;
    }
    return avoidEls;
  }
  function visibleRect(e) {
    var r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    var cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return null;
    // clip by ancestors that hide overflow (carousels, collapsed menus)
    var top = r.top, bottom = r.bottom, left = r.left, right = r.right, n = e.parentElement;
    while (n && n !== document.body && n !== document.documentElement) {
      var s = getComputedStyle(n);
      if (s.visibility === 'hidden' || +s.opacity === 0) return null;
      if (s.overflow !== 'visible' || s.overflowX !== 'visible' || s.overflowY !== 'visible') {
        var pr = n.getBoundingClientRect();
        top = Math.max(top, pr.top); bottom = Math.min(bottom, pr.bottom); left = Math.max(left, pr.left); right = Math.min(right, pr.right);
      }
      n = n.parentElement;
    }
    if (bottom - top < 1 || right - left < 1) return null;
    if (bottom < -50 || top > window.innerHeight + 50) return null;
    return { top: top, bottom: bottom, left: left, right: right };
  }
  function setLift(v) {
    if (v === lift) return;
    lift = v;
    if (v) launcher.style.transform = 'translateY(' + (-v) + 'px)'; else launcher.style.removeProperty('transform');
  }
  function avoidOverlap() {
    avoidQueued = false;
    if (!launcher) return;
    if (isOpen) { setLift(0); return; }
    var mobile = window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
    setLift(0);
    var L = launcher.getBoundingClientRect();
    var hdr = document.querySelector('.site-header, header');
    var minTop = 8;
    if (hdr) { var hs = getComputedStyle(hdr); var hr = hdr.getBoundingClientRect(); if ((hs.position === 'fixed' || hs.position === 'sticky') && hr.bottom > 0) minTop = hr.bottom + AVOID_GAP; }
    var rects = [];
    avoidables().forEach(function (e) { var r = visibleRect(e); if (r && Math.min(r.right, L.right + AVOID_GAP) > Math.max(r.left, L.left - AVOID_GAP)) rects.push(r); });
    function clear(up) {
      var top = L.top - up, bot = L.bottom - up;
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i];
        if (Math.min(r.bottom, bot + AVOID_GAP) > Math.max(r.top, top - AVOID_GAP)) return false;
      }
      return true;
    }
    if (clear(0)) return;
    var maxUp = Math.max(0, L.top - minTop);
    for (var up = 4; up <= maxUp; up += 4) { if (clear(up)) { setLift(up); return; } }
    // no free spot on the right edge: try the left edge at the bottom (rare)
    setLift(0);
  }
  function queueAvoid() { if (!avoidQueued) { avoidQueued = true; (window.requestAnimationFrame || window.setTimeout)(avoidOverlap); } }
  function init() {
    if (document.querySelector('[data-kb-chat]')) return;
    build();
    handleSentReturn();
  }
  // Back from a file-attachment submission: ?sent=1 -> open the chat with a thank-you and clean the URL
  function handleSentReturn() {
    try {
      var u = new URL(location.href);
      if (u.searchParams.get('sent') !== '1') return;
      u.searchParams.delete('sent');
      if (window.history && history.replaceState) history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      open();
      var m = botBubble(false);
      m.appendChild(el('p', 'kbc-card-title', "Thanks, it's on its way to Kavantae."));
      m.appendChild(el('p', null, 'He will reply to the email you gave. Feel free to ask me anything else.'));
      pushBot(m, null);
    } catch (e) { /* ignore */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // Small hook for tests / debugging (read-only)
  window.__kbSiteChatTest = { computeQuote: computeQuote, parseQuoteText: parseQuoteText, quoteToText: quoteToText, RATE_CARD: RATE_CARD };
  window.__kbSiteChatUnderstand = function (t) { var r = understand(t); return { id: r.id, second: r.second || null, dbg: r.dbg }; };
})();
