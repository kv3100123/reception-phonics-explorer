/**
 * Scientific Articulatory Phonetics SVG Engine (Mid-Sagittal Vocal Tract + Frontal Lip Aperture)
 * Covers 100% of the 41 mouth_cue_id entries across all 49 ULS Reception GPCs.
 *
 * Anatomical Landmarks Included in Every Diagram:
 *  1. Nasal Cavity & Velum (Soft Palate): Raised (oral seal) vs Lowered (open velic port for /m, n, ŋ/)
 *  2. Hard Palate, Alveolar Ridge & Upper/Lower Incisors
 *  3. Upper & Lower Lips (Sagittal profile: bilabial seal, labiodental contact, rounded/protruded, spread, open)
 *  4. Tongue Root, Dorsum (Back), Body (Front), Blade & Tip + Secondary Glide Trajectory (diphthongs/clusters)
 *  5. Larynx / Glottis Voicing Indicator (Voiced vocal-fold vibration wave vs Unvoiced open glottis)
 *  6. Frontal Lip & Teeth Inset (showing exact lip aperture, rounding, spread, or tooth/tongue contact)
 */

const TONGUE_PRESETS = {
  // Consonants: [rootX,rootY, dorsumX,dorsumY, bodyX,bodyY, bladeX,bladeY, tipX,tipY]
  neutral_closed: [42, 102, 50, 74, 68, 68, 86, 68, 98, 68],
  labiodental: [42, 102, 50, 76, 68, 72, 84, 72, 95, 72],
  interdental: [42, 102, 50, 74, 68, 68, 88, 64, 113, 62],
  alveolar_stop: [42, 102, 50, 74, 68, 64, 88, 52, 99, 43],
  alveolar_fric: [42, 102, 50, 74, 68, 62, 88, 52, 99, 47],
  alveolar_lat: [42, 102, 54, 78, 70, 68, 88, 54, 99, 43],
  postalveolar_aff: [42, 102, 50, 72, 68, 54, 85, 43, 95, 45],
  postalveolar_fric: [42, 102, 50, 72, 68, 55, 85, 46, 95, 48],
  retroflex_r: [42, 102, 48, 74, 64, 62, 80, 52, 86, 45],
  palatal_y: [42, 102, 50, 68, 68, 46, 86, 50, 97, 58],
  velar_stop: [42, 100, 52, 45, 68, 58, 84, 68, 96, 72],
  glottal_h: [42, 104, 50, 78, 68, 76, 84, 76, 96, 76],

  // Vowels (IPA Vowel Quadrilateral mapped to sagittal oral cavity)
  high_front_ee: [44, 100, 52, 66, 70, 46, 88, 49, 98, 56],
  near_high_front_i: [44, 100, 52, 68, 70, 51, 87, 54, 97, 60],
  mid_front_e: [42, 102, 50, 72, 68, 58, 86, 61, 97, 66],
  open_front_a: [40, 106, 48, 82, 66, 74, 84, 76, 96, 80],
  mid_central_er: [42, 102, 50, 70, 67, 61, 84, 64, 95, 68],
  open_mid_central_u: [41, 104, 49, 75, 66, 67, 84, 70, 95, 74],
  open_back_ar: [38, 106, 46, 82, 64, 78, 82, 80, 95, 82],
  open_back_o: [38, 106, 45, 78, 63, 75, 82, 77, 95, 79],
  mid_back_or: [39, 104, 45, 66, 63, 66, 82, 70, 95, 73],
  near_high_back_oo_s: [42, 102, 48, 56, 64, 58, 82, 65, 95, 70],
  high_back_oo: [43, 100, 48, 49, 63, 53, 82, 63, 95, 68],
};

export const CUE_CONFIG = {
  /* ==================== LABIAL & LABIODENTAL ==================== */
  lips_pop: {
    title: "Voiceless Bilabial Plosive /p/",
    label: "Press both lips shut to seal air, then pop open with a light unvoiced puff — no 'uh'!",
    voicing: "unvoiced",
    nasal: false,
    jaw: 0.12,
    lips: "closed_pop",
    front: "closed_puff",
    tongue: "neutral_closed",
    contact: "bilabial",
    airflow: "burst_front",
  },
  lips_pop_voiced: {
    title: "Voiced Bilabial Plosive /b/",
    label: "Press both lips shut, buzz vocal cords lightly as lips release — clip short without 'uh'!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.14,
    lips: "closed_pop",
    front: "closed_voiced",
    tongue: "neutral_closed",
    contact: "bilabial",
    airflow: "burst_front",
  },
  lips_hum: {
    title: "Voiced Bilabial Nasal /m/",
    label: "Keep both lips gently sealed; lower soft palate so voiced sound hums out through the nose (m-m-m)!",
    voicing: "voiced",
    nasal: true,
    jaw: 0.12,
    lips: "closed_seal",
    front: "closed_hum",
    tongue: "neutral_closed",
    contact: "bilabial",
    airflow: "nasal",
  },
  lip_teeth_air: {
    title: "Voiceless Labiodental Fricative /f/",
    label: "Rest upper front teeth gently on inner bottom lip and blow continuous unvoiced air (f-f-f)!",
    voicing: "unvoiced",
    nasal: false,
    jaw: 0.22,
    lips: "labiodental",
    front: "lip_teeth",
    tongue: "labiodental",
    contact: "labiodental",
    airflow: "stream_front",
  },
  lip_teeth_buzz: {
    title: "Voiced Labiodental Fricative /v/",
    label: "Upper front teeth touch inner bottom lip + vibrate vocal cords continuously (v-v-v, not round 'w')!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.22,
    lips: "labiodental",
    front: "lip_teeth",
    tongue: "labiodental",
    contact: "labiodental",
    airflow: "stream_front",
  },

  /* ==================== DENTAL / INTERDENTAL ==================== */
  tongue_between_teeth: {
    title: "Dental Fricative /θ/ (unvoiced) & /ð/ (voiced)",
    label: "Place tongue tip lightly between upper and lower front teeth; blow soft air (/θ/ thin) or buzz (/ð/ this)!",
    voicing: "both",
    nasal: false,
    jaw: 0.28,
    lips: "neutral",
    front: "interdental",
    tongue: "interdental",
    contact: "interdental",
    airflow: "stream_front",
  },

  /* ==================== ALVEOLAR ==================== */
  teeth_hiss: {
    title: "Voiceless Alveolar Sibilant /s/",
    label: "Tongue blade near alveolar ridge behind upper teeth; teeth nearly closed for a crisp hiss (s-s-s)!",
    voicing: "unvoiced",
    nasal: false,
    jaw: 0.15,
    lips: "spread_slight",
    front: "teeth_close",
    tongue: "alveolar_fric",
    contact: "alveolar_fric",
    airflow: "stream_front",
  },
  teeth_buzz: {
    title: "Voiced Alveolar Sibilant /z/",
    label: "Same narrow alveolar groove behind front teeth as /s/, with vocal cords buzzing like a bee (z-z-z)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.15,
    lips: "spread_slight",
    front: "teeth_close",
    tongue: "alveolar_fric",
    contact: "alveolar_fric",
    airflow: "stream_front",
  },
  tongue_tap: {
    title: "Voiceless Alveolar Plosive /t/",
    label: "Tongue tip seals against alveolar ridge behind top teeth, then releases a crisp unvoiced air tap!",
    voicing: "unvoiced",
    nasal: false,
    jaw: 0.22,
    lips: "neutral",
    front: "tongue_alveolar",
    tongue: "alveolar_stop",
    contact: "alveolar_stop",
    airflow: "burst_front",
  },
  tongue_tap_voiced: {
    title: "Voiced Alveolar Plosive /d/",
    label: "Tongue tip taps the alveolar ridge behind top teeth with brief vocal-cord vibration — no 'duh'!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.24,
    lips: "neutral",
    front: "tongue_alveolar",
    tongue: "alveolar_stop",
    contact: "alveolar_stop",
    airflow: "burst_front",
  },
  nasal_alveolar: {
    title: "Voiced Alveolar Nasal /n/",
    label: "Tongue tip seals firmly on the alveolar ridge while soft palate lowers so sound flows out the nose (n-n-n)!",
    voicing: "voiced",
    nasal: true,
    jaw: 0.24,
    lips: "neutral",
    front: "tongue_alveolar",
    tongue: "alveolar_stop",
    contact: "alveolar_stop",
    airflow: "nasal",
  },
  tongue_up_l: {
    title: "Voiced Alveolar Lateral Approximant /l/",
    label: "Tongue tip presses firmly on the alveolar ridge while voiced air flows smoothly around both sides of the tongue!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.34,
    lips: "neutral",
    front: "tongue_up_visible",
    tongue: "alveolar_lat",
    contact: "alveolar_stop",
    airflow: "lateral",
  },

  /* ==================== POSTALVEOLAR & RETROFLEX ==================== */
  sh_hush: {
    title: "Voiceless Postalveolar Fricative /ʃ/",
    label: "Raise tongue blade behind the alveolar ridge and round lips slightly forward like a quiet 'shhh'!",
    voicing: "unvoiced",
    nasal: false,
    jaw: 0.22,
    lips: "protruded",
    front: "trumpet",
    tongue: "postalveolar_fric",
    contact: "postalveolar",
    airflow: "stream_front",
  },
  affricate_lips: {
    title: "Postalveolar Affricate /dʒ/ ('j') & /tʃ/ ('ch')",
    label: "Press tongue blade to the postalveolar roof with slightly flared lips, then release into friction — no 'uh'!",
    voicing: "both",
    nasal: false,
    jaw: 0.24,
    lips: "protruded",
    front: "trumpet",
    tongue: "postalveolar_aff",
    tongueTarget: "postalveolar_fric",
    contact: "postalveolar",
    airflow: "burst_front",
  },
  tongue_curl_r: {
    title: "Voiced Post-Alveolar Approximant /ɹ/",
    label: "Curl/bunch tongue tip slightly back behind the ridge WITHOUT touching the roof of the mouth; round lips lightly!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.28,
    lips: "protruded_slight",
    front: "round_slight",
    tongue: "retroflex_r",
    contact: "retroflex_gap",
    airflow: "stream_front",
  },

  /* ==================== PALATAL, VELAR & GLOTTAL ==================== */
  glide_y: {
    title: "Voiced Palatal Approximant /j/ ('y')",
    label: "Arch tongue body high toward the hard palate (like a quick '/iː/' posture) and glide smoothly!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.20,
    lips: "spread_slight",
    front: "smile_narrow",
    tongue: "palatal_y",
    contact: "palatal",
    airflow: "stream_front",
  },
  lips_round_w: {
    title: "Voiced Labio-Velar Approximant /w/",
    label: "Pucker lips into a tight small circle while raising the back of the tongue (zero upper-teeth biting)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.18,
    lips: "rounded_tight",
    front: "circle_small",
    tongue: "high_back_oo",
    contact: "labio_velar",
    airflow: "stream_front",
  },
  throat_stop: {
    title: "Voiceless Velar Plosive /k/ ('c, k, ck')",
    label: "Raise back of tongue (dorsum) to seal against the soft palate, then release a light unvoiced velar pop!",
    voicing: "unvoiced",
    nasal: false,
    jaw: 0.30,
    lips: "neutral",
    front: "open_mid",
    tongue: "velar_stop",
    contact: "velar",
    airflow: "burst_front",
  },
  throat_stop_voiced: {
    title: "Voiced Velar Plosive /g/",
    label: "Raise back of tongue against the soft palate and release with a short voiced burst — no 'guh'!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.32,
    lips: "neutral",
    front: "open_mid",
    tongue: "velar_stop",
    contact: "velar",
    airflow: "burst_front",
  },
  nasal_velar: {
    title: "Voiced Velar Nasal /ŋ/ ('ng')",
    label: "Back of tongue seals against the lowered soft palate so voiced sound resonates out through the nose (ng-ng)!",
    voicing: "voiced",
    nasal: true,
    jaw: 0.32,
    lips: "neutral",
    front: "open_mid",
    tongue: "velar_stop",
    contact: "velar",
    airflow: "nasal",
  },
  breath_sigh: {
    title: "Voiceless Glottal Fricative /h/",
    label: "Open mouth and throat naturally; let a gentle unvoiced warm sigh flow from the glottis without throat scraping!",
    voicing: "unvoiced",
    nasal: false,
    jaw: 0.42,
    lips: "neutral",
    front: "open_mid",
    tongue: "glottal_h",
    contact: "glottal",
    airflow: "stream_front",
  },
  qu_kw: {
    title: "Voiceless Velar Stop + Labio-Velar Glide /kw/ ('qu')",
    label: "1) Back of tongue pops /k/ on soft palate → 2) Lips immediately round into a tight /w/ glide!",
    voicing: "both",
    nasal: false,
    jaw: 0.24,
    lips: "rounded_tight",
    front: "circle_small",
    tongue: "velar_stop",
    tongueTarget: "high_back_oo",
    contact: "velar",
    airflow: "burst_front",
  },
  x_ks: {
    title: "Voiceless Velar-Alveolar Cluster /ks/ ('x')",
    label: "1) Back of tongue pops /k/ → 2) Tongue tip/blade slides forward to hiss /s/ — completely unvoiced!",
    voicing: "unvoiced",
    nasal: false,
    jaw: 0.20,
    lips: "spread_slight",
    front: "teeth_close",
    tongue: "velar_stop",
    tongueTarget: "alveolar_fric",
    contact: "velar",
    airflow: "stream_front",
  },

  /* ==================== MONOPHTHONG VOWELS ==================== */
  open_wide: {
    title: "Near-Open Front Unrounded Vowel /æ/ ('a')",
    label: "Drop jaw wide open with corners of lips slightly spread; keep tongue low and forward (short & snappy)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.78,
    lips: "spread_open",
    front: "open_wide",
    tongue: "open_front_a",
    contact: null,
    airflow: "vowel",
  },
  half_open: {
    title: "Open-Mid Front Unrounded Vowel /ɛ/ ('e')",
    label: "Jaw half-open (less wide than 'a'), tongue body mid-high in the front of the mouth!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.46,
    lips: "spread_slight",
    front: "open_mid",
    tongue: "mid_front_e",
    contact: null,
    airflow: "vowel",
  },
  relaxed_smile: {
    title: "Near-Close Near-Front Unrounded Vowel /ɪ/ ('i')",
    label: "Relaxed slight smile, tongue high-front but slightly lower and shorter than long '/iː/' (sit vs seat)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.26,
    lips: "spread_slight",
    front: "smile_narrow",
    tongue: "near_high_front_i",
    contact: null,
    airflow: "vowel",
  },
  round_open: {
    title: "Open Back Rounded Vowel /ɒ/ ('o' — British Short O)",
    label: "Drop jaw open and round lips gently while pulling tongue low and back (short British 'hot, dog')!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.68,
    lips: "rounded_open",
    front: "circle_large",
    tongue: "open_back_o",
    contact: null,
    airflow: "vowel",
  },
  relaxed_center: {
    title: "Open-Mid Central-Back Unrounded Vowel /ʌ/ ('u')",
    label: "Mouth mid-open and completely unrounded; tongue rests low-central (shorter and more central than 'a')!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.52,
    lips: "neutral",
    front: "open_mid",
    tongue: "open_mid_central_u",
    contact: null,
    airflow: "vowel",
  },
  long_smile_ee: {
    title: "Close Front Unrounded Vowel /iː/ ('ee')",
    label: "Spread lips in a wide smile and arch the front of the tongue high near the hard palate — hold long!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.18,
    lips: "spread_wide",
    front: "smile_wide",
    tongue: "high_front_ee",
    contact: null,
    airflow: "vowel",
  },
  lips_round_oo: {
    title: "Close Back Rounded /uː/ (moon) & Near-Close /ʊ/ (book)",
    label: "Round lips forward and raise back of tongue high (/uː/ tight & long in 'moon'; /ʊ/ relaxed & short in 'book')!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.22,
    lips: "rounded_tight",
    front: "circle_small",
    tongue: "high_back_oo",
    tongueTarget: "near_high_back_oo_s",
    contact: null,
    airflow: "vowel",
  },
  open_ah: {
    title: "Open Back Unrounded Vowel /ɑː/ ('ar')",
    label: "Drop jaw wide and keep tongue low and back (like saying 'aaah' for the doctor — British non-rhotic /ɑː/)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.80,
    lips: "neutral",
    front: "open_wide",
    tongue: "open_back_ar",
    contact: null,
    airflow: "vowel",
  },
  round_or: {
    title: "Mid-Back Rounded Long Vowel /ɔː/ ('or')",
    label: "Push lips into a medium-tight round circle with tongue mid-back — hold smooth British /ɔː/ without 'r' curl!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.44,
    lips: "rounded_tight",
    front: "circle_med",
    tongue: "mid_back_or",
    contact: null,
    airflow: "vowel",
  },
  neutral_er: {
    title: "Open-Mid Central Unrounded Long Vowel /ɜː/ ('ur')",
    label: "Relax lips and jaw in neutral position; hold tongue flat in the exact center of the mouth (British /ɜː/)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.38,
    lips: "neutral",
    front: "open_mid",
    tongue: "mid_central_er",
    contact: null,
    airflow: "vowel",
  },
  schwa_er: {
    title: "Mid-Central Unstressed Vowel /ə/ ('er')",
    label: "Completely relaxed jaw, lips, and central tongue — a short, light British ending sound (/ə/ as in 'hammer')!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.34,
    lips: "neutral",
    front: "open_mid",
    tongue: "mid_central_er",
    contact: null,
    airflow: "vowel",
  },

  /* ==================== DIPHTHONGS & CENTERING GLIDES ==================== */
  diphthong_glide: {
    title: "Closing Front Diphthong /eɪ/ ('ai') & /aɪ/ ('igh')",
    label: "Two-part tongue glide: start with jaw open (1) and glide smoothly upward toward high-front /ɪ/ (2)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.56,
    lips: "spread_slight",
    front: "glide_open_to_smile",
    tongue: "mid_front_e",
    tongueTarget: "near_high_front_i",
    contact: null,
    airflow: "vowel",
  },
  british_oa: {
    title: "British Closing Back Diphthong /əʊ/ ('oa')",
    label: "1) Start relaxed in the center (/ə/) → 2) Glide back while rounding lips into a small circle (/ʊ/)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.38,
    lips: "rounded_tight",
    front: "glide_neutral_to_round",
    tongue: "mid_central_er",
    tongueTarget: "near_high_back_oo_s",
    contact: null,
    airflow: "vowel",
  },
  diphthong_ow: {
    title: "Closing Back Diphthong /aʊ/ ('ow')",
    label: "1) Drop jaw wide open (/a/) → 2) Glide tongue high-back while rounding lips into /ʊ/!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.72,
    lips: "rounded_open",
    front: "glide_open_to_round",
    tongue: "open_front_a",
    tongueTarget: "near_high_back_oo_s",
    contact: null,
    airflow: "vowel",
  },
  diphthong_oi: {
    title: "Closing Front Diphthong /ɔɪ/ ('oi')",
    label: "1) Start with rounded back '/ɔ/' lips → 2) Unround and glide tongue forward and high to '/ɪ/'!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.45,
    lips: "spread_slight",
    front: "glide_round_to_smile",
    tongue: "mid_back_or",
    tongueTarget: "near_high_front_i",
    contact: null,
    airflow: "vowel",
  },
  triphthong_ear: {
    title: "British Centering Diphthong /ɪə/ ('ear')",
    label: "1) Start high-front at '/ɪ/' → 2) Glide tongue smoothly to the relaxed center '/ə/' (no American r-curl)!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.32,
    lips: "spread_slight",
    front: "smile_narrow",
    tongue: "near_high_front_i",
    tongueTarget: "mid_central_er",
    contact: null,
    airflow: "vowel",
  },
  triphthong_air: {
    title: "British Centering Diphthong /eə/ ('air')",
    label: "1) Start mid-open front '/e/' → 2) Glide smoothly to the relaxed center '/ə/'!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.48,
    lips: "neutral",
    front: "open_mid",
    tongue: "mid_front_e",
    tongueTarget: "mid_central_er",
    contact: null,
    airflow: "vowel",
  },
  triphthong_ure: {
    title: "British Palatal + Centering Glide /jʊə/ ('ure')",
    label: "Quick palatal '/j/' + rounded '/ʊ/' gliding smoothly into central '/ə/' (as in 'pure, cure')!",
    voicing: "voiced",
    nasal: false,
    jaw: 0.32,
    lips: "rounded_tight",
    front: "glide_neutral_to_round",
    tongue: "near_high_back_oo_s",
    tongueTarget: "mid_central_er",
    contact: null,
    airflow: "vowel",
  },
};

function buildTonguePath(pts) {
  const [rx, ry, dx, dy, bx, by, blx, bly, tx, ty] = pts;
  return `M ${rx} ${ry} Q ${dx - 4} ${dy} ${bx} ${by} Q ${blx} ${bly} ${tx} ${ty} Q ${blx - 2} ${ty + 13} ${rx + 14} ${ry + 4} Z`;
}

function buildTongueSpine(pts) {
  const [rx, ry, dx, dy, bx, by, blx, bly, tx, ty] = pts;
  return `M ${rx} ${ry - 2} Q ${dx - 4} ${dy - 2} ${bx} ${by} Q ${blx} ${bly} ${tx} ${ty}`;
}

function renderContactMarker(contact) {
  switch (contact) {
    case "bilabial":
      return `<circle cx="114" cy="58" r="5" fill="#EF4444" fill-opacity="0.28" stroke="#DC2626" stroke-width="1.8"/>`;
    case "labiodental":
      return `<circle cx="108" cy="54" r="5" fill="#EF4444" fill-opacity="0.28" stroke="#DC2626" stroke-width="1.8"/>`;
    case "interdental":
      return `<circle cx="110" cy="60" r="5" fill="#EF4444" fill-opacity="0.28" stroke="#DC2626" stroke-width="1.8"/>`;
    case "alveolar_stop":
    case "alveolar_fric":
      return `<circle cx="98" cy="43" r="5" fill="#EF4444" fill-opacity="0.28" stroke="#DC2626" stroke-width="1.8"/>`;
    case "postalveolar":
      return `<circle cx="86" cy="43" r="5.5" fill="#EF4444" fill-opacity="0.28" stroke="#DC2626" stroke-width="1.8"/>`;
    case "retroflex_gap":
      return `<circle cx="86" cy="41" r="4.5" fill="none" stroke="#0EA5A4" stroke-width="1.8" stroke-dasharray="2 2"/>
              <text x="86" y="34" text-anchor="middle" font-size="6.5" font-weight="800" fill="#0F766E">NO TOUCH</text>`;
    case "palatal":
      return `<circle cx="70" cy="43" r="5" fill="#EF4444" fill-opacity="0.25" stroke="#DC2626" stroke-width="1.8"/>`;
    case "velar":
      return `<circle cx="51" cy="44" r="5.5" fill="#EF4444" fill-opacity="0.28" stroke="#DC2626" stroke-width="1.8"/>`;
    case "labio_velar":
      return `<circle cx="50" cy="48" r="4.5" fill="#EF4444" fill-opacity="0.22" stroke="#DC2626" stroke-width="1.5"/>
              <circle cx="115" cy="58" r="4.5" fill="#EF4444" fill-opacity="0.22" stroke="#DC2626" stroke-width="1.5"/>`;
    case "glottal":
      return `<circle cx="38" cy="114" r="5" fill="#0EA5A4" fill-opacity="0.25" stroke="#0EA5A4" stroke-width="1.6"/>`;
    default:
      return "";
  }
}

function renderAirflow(airflow, jawShift) {
  if (airflow === "nasal") {
    return `
      <path d="M 46 42 Q 66 24 114 27" fill="none" stroke="#0EA5A4" stroke-width="2.2" stroke-dasharray="3 2" stroke-linecap="round"/>
      <polygon points="118,27 112,24 112,30" fill="#0EA5A4"/>
      <text x="82" y="21" text-anchor="middle" font-size="6.5" font-weight="800" fill="#0F766E">NASAL AIR</text>
    `;
  }
  if (airflow === "burst_front") {
    return `
      <path d="M 118 56 l 12 -5 M 119 60 l 14 0 M 118 64 l 12 5" stroke="#0EA5A4" stroke-width="2.2" stroke-linecap="round"/>
    `;
  }
  if (airflow === "lateral") {
    return `
      <path d="M 78 62 Q 96 64 124 62" fill="none" stroke="#0EA5A4" stroke-width="2.2" stroke-dasharray="4 2" stroke-linecap="round"/>
      <text x="78" y="88" font-size="6.5" font-weight="800" fill="#0F766E">SIDE AIRFLOW</text>
    `;
  }
  if (airflow === "stream_front") {
    return `
      <path d="M 116 ${57 + jawShift * 0.2} C 123 ${54 + jawShift * 0.2}, 126 ${60 + jawShift * 0.2}, 133 ${57 + jawShift * 0.2}" fill="none" stroke="#0EA5A4" stroke-width="2.2" stroke-linecap="round"/>
      <polygon points="135,${57 + jawShift * 0.2} 130,${54 + jawShift * 0.2} 130,${60 + jawShift * 0.2}" fill="#0EA5A4"/>
    `;
  }
  return `
    <path d="M 116 ${60 + jawShift * 0.3} Q 125 ${57 + jawShift * 0.3} 132 ${60 + jawShift * 0.3}" fill="none" stroke="#0EA5A4" stroke-width="2" stroke-dasharray="2 2" stroke-linecap="round"/>
  `;
}

function renderSagittal(cfg) {
  const jawShift = Math.round((cfg.jaw || 0.25) * 20);
  const pts = TONGUE_PRESETS[cfg.tongue] || TONGUE_PRESETS.mid_central_er;
  const targetPts = cfg.tongueTarget ? TONGUE_PRESETS[cfg.tongueTarget] : null;

  // Velum (soft palate): lowered opens velic port to nasal cavity; raised seals against pharyngeal wall
  const velumPath = cfg.nasal
    ? `M 58 38 Q 48 44 46 54` // lowered forward
    : `M 58 38 Q 42 40 35 48`; // raised back to seal pharyngeal wall

  // Upper & lower lips profile in sagittal cross-section
  const lipProtrude = cfg.lips === "protruded" || cfg.lips === "rounded_tight" ? 5 : cfg.lips === "protruded_slight" || cfg.lips === "rounded_open" ? 3 : 0;
  const upperLipY = 48;
  const lowerLipY = cfg.lips === "closed_pop" || cfg.lips === "closed_seal" ? 55 : cfg.lips === "labiodental" ? 56 : 58 + jawShift;
  const lowerLipX = cfg.lips === "labiodental" ? 107 : 112 + lipProtrude;

  // Voicing badge at larynx (throat base)
  const larynxBadge =
    cfg.voicing === "voiced"
      ? `<g transform="translate(26, 114)">
           <rect x="-18" y="-7" width="54" height="13" rx="6" fill="#FEF3C7" stroke="#F59E0B" stroke-width="1.3"/>
           <path d="M -12 0 l 3 -3 l 3 6 l 3 -6 l 3 6 l 3 -3" fill="none" stroke="#D97706" stroke-width="1.6" stroke-linecap="round"/>
           <text x="14" y="2.5" text-anchor="middle" font-size="6.5" font-weight="800" fill="#92400E">VOICED</text>
         </g>`
      : cfg.voicing === "both"
        ? `<g transform="translate(26, 114)">
             <rect x="-18" y="-7" width="60" height="13" rx="6" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.3"/>
             <text x="12" y="2.5" text-anchor="middle" font-size="6.2" font-weight="800" fill="#0369A1">UNV / VOICED</text>
           </g>`
        : `<g transform="translate(26, 114)">
             <rect x="-18" y="-7" width="58" height="13" rx="6" fill="#F1F5F9" stroke="#64748B" stroke-width="1.2"/>
             <text x="11" y="2.5" text-anchor="middle" font-size="6.2" font-weight="800" fill="#334155">AIR ONLY</text>
           </g>`;

  const targetOverlay = targetPts
    ? `<path d="${buildTongueSpine(targetPts)}" fill="none" stroke="#0EA5A4" stroke-width="2.5" stroke-dasharray="4 2" stroke-linecap="round"/>
       <circle cx="${pts[4]}" cy="${pts[5]}" r="3" fill="#E11D48"/>
       <circle cx="${targetPts[4]}" cy="${targetPts[5]}" r="3" fill="#0EA5A4"/>
       <path d="M ${pts[4]} ${pts[5]} L ${targetPts[4]} ${targetPts[5]}" stroke="#0F172A" stroke-width="1.4" marker-end="url(#arrowGlide)"/>`
    : "";

  return `
    <!-- Sagittal Panel Frame -->
    <rect x="4" y="6" width="136" height="122" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="10" y="16" font-size="6.8" font-weight="800" fill="#475569">SAGITTAL VOCAL TRACT</text>

    <!-- Nasal Cavity Roof & Floor -->
    <path d="M 35 34 L 35 110" stroke="#64748B" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M 44 22 Q 78 18 110 30" fill="none" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M 58 38 L 96 38" stroke="#475569" stroke-width="2.2" stroke-linecap="round"/>

    <!-- Soft Palate (Velum) + Hard Palate + Alveolar Ridge -->
    <path d="${velumPath}" fill="none" stroke="${cfg.nasal ? "#0EA5A4" : "#334155"}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M 58 38 Q 74 34 88 38 Q 96 40 100 44" fill="none" stroke="#334155" stroke-width="3" stroke-linecap="round"/>

    <!-- Upper & Lower Incisors (Teeth) -->
    <rect x="101" y="41" width="5.5" height="9.5" rx="1.5" fill="#FFFFFF" stroke="#334155" stroke-width="1.5"/>
    <rect x="101" y="${54 + jawShift}" width="5.5" height="9" rx="1.5" fill="#FFFFFF" stroke="#334155" stroke-width="1.5"/>

    <!-- Upper & Lower Lips -->
    <path d="M 104 38 Q ${114 + lipProtrude} 42 ${112 + lipProtrude} ${upperLipY}" fill="none" stroke="#E11D48" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M 103 ${64 + jawShift} Q ${lowerLipX + 2} ${lowerLipY + 4} ${lowerLipX} ${lowerLipY}" fill="none" stroke="#E11D48" stroke-width="4.5" stroke-linecap="round"/>

    <!-- Anatomical Tongue Body, Blade & Tip -->
    <path d="${buildTonguePath(pts)}" fill="#FDA4AF" fill-opacity="0.78" stroke="#E11D48" stroke-width="2.4" stroke-linejoin="round"/>
    ${targetOverlay}
    ${renderContactMarker(cfg.contact)}
    ${renderAirflow(cfg.airflow, jawShift)}
    ${larynxBadge}
  `;
}

function renderFrontal(cfg) {
  const cx = 192;
  const cy = 62;
  let inner = "";

  switch (cfg.front) {
    case "closed_puff":
    case "closed_voiced":
    case "closed_hum":
      inner = `
        <path d="M ${cx - 26} ${cy} Q ${cx} ${cy - 6} ${cx + 26} ${cy} Q ${cx} ${cy + 6} ${cx - 26} ${cy} Z" fill="#FDA4AF" stroke="#E11D48" stroke-width="2.5"/>
        <line x1="${cx - 24}" y1="${cy}" x2="${cx + 24}" y2="${cy}" stroke="#881337" stroke-width="2.2" stroke-linecap="round"/>
        ${cfg.front === "closed_puff" ? `<circle cx="${cx}" cy="${cy}" r="12" fill="none" stroke="#0EA5A4" stroke-width="1.8" stroke-dasharray="3 2"/>` : ""}
      `;
      break;
    case "lip_teeth":
      inner = `
        <path d="M ${cx - 25} ${cy - 4} Q ${cx} ${cy - 14} ${cx + 25} ${cy - 4}" fill="none" stroke="#E11D48" stroke-width="4" stroke-linecap="round"/>
        <rect x="${cx - 16}" y="${cy - 6}" width="7.5" height="8" rx="1" fill="#FFF" stroke="#334155" stroke-width="1.4"/>
        <rect x="${cx - 8}" y="${cy - 6}" width="7.5" height="8" rx="1" fill="#FFF" stroke="#334155" stroke-width="1.4"/>
        <rect x="${cx}" y="${cy - 6}" width="7.5" height="8" rx="1" fill="#FFF" stroke="#334155" stroke-width="1.4"/>
        <rect x="${cx + 8}" y="${cy - 6}" width="7.5" height="8" rx="1" fill="#FFF" stroke="#334155" stroke-width="1.4"/>
        <path d="M ${cx - 24} ${cy + 3} Q ${cx} ${cy + 11} ${cx + 24} ${cy + 3}" fill="none" stroke="#E11D48" stroke-width="5.5" stroke-linecap="round"/>
      `;
      break;
    case "interdental":
      inner = `
        <ellipse cx="${cx}" cy="${cy}" rx="25" ry="12" fill="#1E293B" stroke="#E11D48" stroke-width="3.5"/>
        <rect x="${cx - 16}" y="${cy - 9}" width="32" height="6" rx="1.5" fill="#FFF" stroke="#334155" stroke-width="1.2"/>
        <rect x="${cx - 14}" y="${cy + 4}" width="28" height="5" rx="1.5" fill="#FFF" stroke="#334155" stroke-width="1.2"/>
        <ellipse cx="${cx}" cy="${cy}" rx="12" ry="4.5" fill="#FB7185" stroke="#BE123C" stroke-width="1.5"/>
      `;
      break;
    case "teeth_close":
      inner = `
        <ellipse cx="${cx}" cy="${cy}" rx="25" ry="11" fill="#1E293B" stroke="#E11D48" stroke-width="3.5"/>
        <rect x="${cx - 18}" y="${cy - 6}" width="36" height="5.8" rx="1" fill="#FFF" stroke="#334155" stroke-width="1.2"/>
        <rect x="${cx - 18}" y="${cy + 0.2}" width="36" height="5.8" rx="1" fill="#FFF" stroke="#334155" stroke-width="1.2"/>
      `;
      break;
    case "tongue_alveolar":
    case "tongue_up_visible":
      inner = `
        <ellipse cx="${cx}" cy="${cy}" rx="24" ry="14" fill="#1E293B" stroke="#E11D48" stroke-width="3.5"/>
        <rect x="${cx - 16}" y="${cy - 11}" width="32" height="5.5" rx="1" fill="#FFF" stroke="#334155" stroke-width="1.2"/>
        <path d="M ${cx - 10} ${cy + 9} Q ${cx} ${cy - 8} ${cx + 10} ${cy + 9} Z" fill="#FB7185" stroke="#BE123C" stroke-width="1.5"/>
      `;
      break;
    case "trumpet":
    case "round_slight":
      inner = `
        <ellipse cx="${cx}" cy="${cy}" rx="18" ry="14" fill="#FDA4AF" stroke="#E11D48" stroke-width="3.5"/>
        <ellipse cx="${cx}" cy="${cy}" rx="10" ry="7" fill="#1E293B"/>
      `;
      break;
    case "circle_small":
      inner = `
        <circle cx="${cx}" cy="${cy}" r="16" fill="#FDA4AF" stroke="#E11D48" stroke-width="4"/>
        <circle cx="${cx}" cy="${cy}" r="6.5" fill="#1E293B"/>
      `;
      break;
    case "circle_med":
      inner = `
        <circle cx="${cx}" cy="${cy}" r="19" fill="#FDA4AF" stroke="#E11D48" stroke-width="4"/>
        <circle cx="${cx}" cy="${cy}" r="10" fill="#1E293B"/>
      `;
      break;
    case "circle_large":
      inner = `
        <ellipse cx="${cx}" cy="${cy}" rx="20" ry="22" fill="#1E293B" stroke="#E11D48" stroke-width="4"/>
        <path d="M ${cx - 11} ${cy + 13} Q ${cx} ${cy + 7} ${cx + 11} ${cy + 13}" fill="none" stroke="#FB7185" stroke-width="4" stroke-linecap="round"/>
      `;
      break;
    case "smile_wide":
      inner = `
        <path d="M ${cx - 28} ${cy - 1} Q ${cx} ${cy - 10} ${cx + 28} ${cy - 1} Q ${cx} ${cy + 12} ${cx - 28} ${cy - 1} Z" fill="#1E293B" stroke="#E11D48" stroke-width="3.5"/>
        <rect x="${cx - 19}" y="${cy - 5}" width="38" height="5" rx="1" fill="#FFF"/>
        <path d="M ${cx - 31} ${cy - 1} l -5 0 M ${cx + 31} ${cy - 1} l 5 0" stroke="#0EA5A4" stroke-width="2" stroke-linecap="round"/>
      `;
      break;
    case "smile_narrow":
      inner = `
        <ellipse cx="${cx}" cy="${cy}" rx="24" ry="10" fill="#1E293B" stroke="#E11D48" stroke-width="3.5"/>
        <path d="M ${cx - 13} ${cy + 4} Q ${cx} ${cy} ${cx + 13} ${cy + 4}" fill="none" stroke="#FB7185" stroke-width="3.5" stroke-linecap="round"/>
      `;
      break;
    case "open_wide":
      inner = `
        <ellipse cx="${cx}" cy="${cy + 2}" rx="24" ry="20" fill="#1E293B" stroke="#E11D48" stroke-width="4"/>
        <rect x="${cx - 14}" y="${cy - 15}" width="28" height="5" rx="1" fill="#FFF"/>
        <path d="M ${cx - 15} ${cy + 13} Q ${cx} ${cy + 5} ${cx + 15} ${cy + 13}" fill="#FB7185" stroke="#BE123C" stroke-width="1.5"/>
      `;
      break;
    default:
      // open_mid or diphthong glides
      inner = `
        <ellipse cx="${cx}" cy="${cy}" rx="22" ry="14" fill="#1E293B" stroke="#E11D48" stroke-width="3.5"/>
        <path d="M ${cx - 12} ${cy + 7} Q ${cx} ${cy + 2} ${cx + 12} ${cy + 7}" fill="none" stroke="#FB7185" stroke-width="4" stroke-linecap="round"/>
        ${cfg.front && cfg.front.startsWith("glide_") ? `<circle cx="${cx}" cy="${cy}" r="7" fill="none" stroke="#0EA5A4" stroke-width="1.8" stroke-dasharray="3 2"/>` : ""}
      `;
      break;
  }

  return `
    <rect x="144" y="6" width="96" height="122" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
    <text x="192" y="16" text-anchor="middle" font-size="6.8" font-weight="800" fill="#475569">FRONT LIP VIEW</text>
    ${inner}
    <text x="192" y="106" text-anchor="middle" font-size="6.6" font-weight="800" fill="#1E293B">${cfg.nasal ? "Velum: OPEN (Nasal)" : "Velum: SEALED (Oral)"}</text>
    <text x="192" y="118" text-anchor="middle" font-size="6.4" font-weight="700" fill="#64748B">${cfg.tongueTarget ? "Dynamic Glide (1→2)" : "Static Target"}</text>
  `;
}

export function renderMouthCue(cueId) {
  const cfg = CUE_CONFIG[cueId] || CUE_CONFIG.schwa_er;
  const svg = `<svg viewBox="0 0 244 134" role="img" aria-label="${cfg.title}">
    <defs>
      <marker id="arrowGlide" markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
        <polygon points="0 0, 6 3, 0 6" fill="#0F172A"/>
      </marker>
    </defs>
    ${renderSagittal(cfg)}
    ${renderFrontal(cfg)}
  </svg>`;
  return {
    title: cfg.title,
    label: cfg.label,
    svg,
  };
}
