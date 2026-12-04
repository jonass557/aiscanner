// Complete TradingView Left Drawing Sidebar catalog: tools, submenus, emojis, stickers, icons

export const TV_CURSOR_TOOLS = [
  { id: 'cross', label: 'Cross', type: 'cursor' },
  { id: 'dot', label: 'Dot', type: 'cursor' },
  { id: 'arrow', label: 'Arrow', type: 'cursor' },
  { id: 'demonstration', label: 'Demonstration', type: 'cursor' },
  { id: 'eraser', label: 'Eraser', type: 'cursor' },
];

export const TV_LINE_TOOLS = {
  LINES: [
    { id: 'trendline', label: 'Trendline', shortcut: 'Alt + T' },
    { id: 'ray', label: 'Ray' },
    { id: 'info_line', label: 'Info line' },
    { id: 'extended_line', label: 'Extended line' },
    { id: 'trend_angle', label: 'Trend angle' },
    { id: 'horizontal', label: 'Horizontal line', shortcut: 'Alt + H' },
    { id: 'horizontal_ray', label: 'Horizontal ray', shortcut: 'Alt + J' },
    { id: 'vertical', label: 'Vertical line', shortcut: 'Alt + V' },
    { id: 'crossline', label: 'Crossline', shortcut: 'Alt + C' },
  ],
  CHANNELS: [
    { id: 'parallel_channel', label: 'Parallel channel' },
    { id: 'regression_trend', label: 'Regression trend' },
    { id: 'flat_channel', label: 'Flat top/bottom' },
    { id: 'disjoint_channel', label: 'Disjoint channel' },
  ],
  PITCHFORKS: [
    { id: 'pitchfork', label: 'Pitchfork' },
    { id: 'schiff_pitchfork', label: 'Schiff pitchfork' },
    { id: 'modified_schiff_pitchfork', label: 'Modified Schiff pitchfork' },
    { id: 'inside_pitchfork', label: 'Inside pitchfork' },
  ],
};

export const TV_FIB_GANN_TOOLS = {
  FIBONACCI: [
    { id: 'fibonacci', label: 'Fib retracement', shortcut: 'Alt + F' },
    { id: 'fib_extension', label: 'Trend-based fib extension' },
    { id: 'fib_channel', label: 'Fib channel' },
    { id: 'fib_timezone', label: 'Fib time zone' },
    { id: 'fib_fan', label: 'Fib speed resistance fan' },
    { id: 'fib_trend_time', label: 'Trend-based fib time' },
    { id: 'fib_circles', label: 'Fib circles' },
    { id: 'fib_spiral', label: 'Fib spiral' },
    { id: 'fib_arcs', label: 'Fib speed resistance arcs' },
    { id: 'fib_wedge', label: 'Fib wedge' },
    { id: 'pitchfan', label: 'Pitchfan' },
  ],
  GANN: [
    { id: 'gann_box', label: 'Gann box' },
    { id: 'gann_square_fixed', label: 'Gann square fixed' },
    { id: 'gann_square', label: 'Gann square' },
    { id: 'gann_fan', label: 'Gann fan' },
  ],
};

export const TV_PATTERN_TOOLS = {
  'CHART PATTERNS': [
    { id: 'xabcd', label: 'XABCD pattern' },
    { id: 'cypher', label: 'Cypher pattern' },
    { id: 'head_shoulders', label: 'Head and shoulders' },
    { id: 'abcd', label: 'ABCD pattern' },
    { id: 'triangle_pattern', label: 'Triangle pattern' },
    { id: 'three_drives', label: 'Three drives pattern' },
  ],
  'ELLIOTT WAVES': [
    { id: 'elliott_impulse', label: 'Elliott impulse wave (1-2-3-4-5)' },
    { id: 'elliott_correction', label: 'Elliott correction wave (A-B-C)' },
    { id: 'elliott_triangle', label: 'Elliott triangle wave (A-B-C-D-E)' },
    { id: 'elliott_double', label: 'Elliott double combo wave (W-X-Y)' },
    { id: 'elliott_triple', label: 'Elliott triple combo wave (W-X-Y-X-Z)' },
  ],
  CYCLES: [
    { id: 'cyclic_lines', label: 'Cyclic lines' },
    { id: 'time_cycles', label: 'Time cycles' },
    { id: 'sine_line', label: 'Sine line' },
  ],
};

export const TV_FORECAST_TOOLS = {
  FORECASTING: [
    { id: 'long_position', label: 'Long position' },
    { id: 'short_position', label: 'Short position' },
    { id: 'position_forecast', label: 'Position forecast' },
    { id: 'bars_pattern', label: 'Bars pattern' },
    { id: 'ghost_feed', label: 'Ghost feed' },
    { id: 'sector', label: 'Sector' },
  ],
  'VOLUME-BASED': [
    { id: 'anchored_vwap', label: 'Anchored VWAP' },
    { id: 'fixed_vp', label: 'Fixed range volume profile' },
    { id: 'anchored_vp', label: 'Anchored volume profile' },
  ],
  MEASURERS: [
    { id: 'price_range', label: 'Price range' },
    { id: 'date_range', label: 'Date range' },
    { id: 'date_price_range', label: 'Date and price range' },
  ],
};

export const TV_BRUSH_SHAPE_TOOLS = {
  BRUSHES: [
    { id: 'brush', label: 'Brush' },
    { id: 'highlighter', label: 'Highlighter' },
  ],
  ARROWS: [
    { id: 'arrow_marker', label: 'Arrow marker' },
    { id: 'arrow_line', label: 'Arrow' },
    { id: 'arrow_up', label: 'Arrow mark up' },
    { id: 'arrow_down', label: 'Arrow mark down' },
  ],
  SHAPES: [
    { id: 'rectangle', label: 'Rectangle', shortcut: 'Alt + Shift + R' },
    { id: 'rotated_rectangle', label: 'Rotated rectangle' },
    { id: 'path', label: 'Path' },
    { id: 'circle', label: 'Circle' },
    { id: 'ellipse', label: 'Ellipse' },
    { id: 'polyline', label: 'Polyline' },
    { id: 'triangle', label: 'Triangle' },
    { id: 'arc', label: 'Arc' },
    { id: 'curve', label: 'Curve' },
    { id: 'double_curve', label: 'Double curve' },
  ],
};

export const TV_TEXT_TOOLS = {
  'TEXT AND NOTES': [
    { id: 'text', label: 'Text' },
    { id: 'anchored_text', label: 'Anchored text' },
    { id: 'note', label: 'Note' },
    { id: 'price_note', label: 'Price note' },
    { id: 'pin', label: 'Pin' },
    { id: 'table', label: 'Table' },
    { id: 'callout', label: 'Callout' },
    { id: 'comment', label: 'Comment' },
    { id: 'price_label', label: 'Price label' },
    { id: 'signpost', label: 'Signpost' },
    { id: 'flag_mark', label: 'Flag mark' },
  ],
  CONTENT: [
    { id: 'image', label: 'Image' },
    { id: 'post', label: 'Post' },
    { id: 'idea_note', label: 'Idea' },
  ],
};

export const TV_STICKERS = [
  { id: 'moon_rocket', label: 'To The Moon', emoji: '🚀🌕', color: '#2563eb' },
  { id: 'btc_king', label: 'Bitcoin King', emoji: '₿👑', color: '#f59e0b' },
  { id: 'doge_sun', label: 'Doge Sun', emoji: '🐕☀️', color: '#eab308' },
  { id: 'money_skull', label: 'Money Skull', emoji: '💀💲', color: '#ec4899' },
  { id: 'yolo', label: 'YOLO', emoji: '🏆YOLO', color: '#16a34a' },
  { id: 'whale', label: 'Whale', emoji: '🐋💨', color: '#0284c7' },
  { id: 'wagmi', label: 'WAGMI', emoji: '💎WAGMI', color: '#06b6d4' },
  { id: 'tendies', label: 'Tendies', emoji: '🍗🔥', color: '#f97316' },
  { id: 'short_scale', label: 'Short', emoji: '⚖️SHORT', color: '#db2777' },
  { id: 'rugged', label: 'Rugged', emoji: '💸RUG', color: '#10b981' },
  { id: 'shill', label: 'SHILL', emoji: '🐴SHILL', color: '#ca8a04' },
  { id: 'rekt', label: 'REKT', emoji: '⛵REKT', color: '#dc2626' },
  { id: 'no_sell', label: 'NO SELL', emoji: '🚫SELL', color: '#ef4444' },
  { id: 'diamond_hand', label: 'Paper/Diamond', emoji: '🖐️💎', color: '#ec4899' },
  { id: 'og', label: 'OG Knight', emoji: '⚔️OG', color: '#7c3aed' },
];

export const TV_EMOJI_CATEGORIES = [
  {
    id: 'smiles',
    label: 'SMILES & PEOPLE',
    icon: '😊',
    emojis: [
      '😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','🙃','😉','😌','😍','🥰','😘','😗','😙','😚','😋','😛','😝','😜','🤪','🤨','🧐','🤓','😎','🤩','🥳','😏','😒','😞','😔','😟','😕','🙁','☹️','😣','😖','😫','😩','🥺','😢','😭','😤','😠','😡','🤬','🤯','😳','🥵','🥶','😱','😨','😰','😥','😓','🤗','🤔','🤭','🤫','🤥','😶','😐','😑','😬','🙄','😯','😦','😧','😮','😲','🥱','😴','🤤','😪','😵','🤐','🥴','🤢','🤮','🤧','😷','🤒','🤕','🤑','🤠','😈','👿','👹','👺','🤡','💩','👻','💀','☠️','👽','👾','🤖','🎃','😺','😸','😹','😻','😼','😽','🙀','😿','😾','👋','🤚','🖐️','✋','🖖','👌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏',
    ],
  },
  {
    id: 'animals',
    label: 'ANIMALS & NATURE',
    icon: '🦄',
    emojis: [
      '🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐽','🐸','🐵','🙈','🙉','🙊','🐒','🐔','🐧','🐦','🐤','🐣','🐥','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🐛','🦋','🐌','🐞','🐜','🦟','🦗','🕷️','🕸️','🦂','🐢','🐍','🦎','🦖','🦕','🐙','🦑','🦐','🦞','🦀','🐡','🐠','🐟','🐬','🐳','🐋','🦈','🐊','🐅','🐆','🦓','🦍','🦧','🐘','🦛','🦏','🐪','🐫','🦒','🦘','🐃','🐂','🐄','🐎','🐖','🐏','🐑','🦙','🐐','🦌','🐕','🐩','🦮','🐕‍🦺','🐈','🐓','🦃','🦚','🦜','🦢','🦩','🕊️','🐇','🦝','🦨','🦡','🦦','🦥','🐁','🐀','🐿️','🦔','🐾','🐉','🐲','🌵','🎄','🌲','🌳','🌴','🌱','🌿','☘️','🍀','🎍','🎋','🍃','🍂','🍁','🍄','🐚','🌾','💐','🌷','🌹','🥀','🌺','🌸','🌼','🌻',
    ],
  },
  {
    id: 'food',
    label: 'FOOD & DRINK',
    icon: '🍔',
    emojis: [
      '🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🍈','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🍆','🥑','🥦','🥬','🥒','🌶️','🌽','🥕','🧄','🧅','🥔','🍠','🥐','🥯','🍞','🥖','🥨','🧀','🥚','🍳','🧈','🥞','🧇','🥓','🥩','🍗','🍖','🦴','🌭','🍔','🍟','🍕','🥪','🥙','🧆','🌮','🌯','🥗','🥘','🥫','🍝','🍜','🍲','🍛','🍣','🍱','🥟','🦪','🍤','🍙','🍚','🍘','🍥','🥠','🥮','🍢','🍡','🍧','🍨','🍦','🥧','🧁','🍰','🎂','🍮','🍭','🍬','🍫','🍿','🍩','🍪','🌰','🥜','🍯','🥛','🍼','☕','🍵','🧃','🥤','🍶','🍺','🍻','🥂','🍷','🥃','🍸','🍹','🧉','🍾','🧊','🥄','🍴','🍽️','🥣','🥡','🥢','🧂',
    ],
  },
  {
    id: 'activity',
    label: 'ACTIVITY',
    icon: '🏀',
    emojis: [
      '⚽','🏀','🏈','⚾','🥎','🎾','🏐','🏉','🥏','🎱','🪀','🏓','🏸','🏒','🏑','🥍','🏏','🥅','⛳','🪁','🏹','🎣','🤿','🥊','🥋','🎽','🛹','🛷','⛸️','🥌','🎿','⛷️','🏂','🪂','🏋️','🤼','🤸','⛹️','🤺','🤾','🏌️','🏇','🧘','🏄','🏊','🤽','🚣','🧗','🚴','🏆','🥇','🥈','🥉','🏅','🎖️','🏵️','🎗️','🎫','🎟️','🎪','🤹','🎭','🎨','🎬','🎤','🎧','🎼','🎹','🥁','🎷','🎺','🎸','🪕','🎻','🎲','🎯','🎳','🎮','🎰','🧩',
    ],
  },
  {
    id: 'travel',
    label: 'TRAVEL & PLACES',
    icon: '🚀',
    emojis: [
      '🚗','🚕','🚙','🚌','🚎','🏎️','🚓','🚑','🚒','🚐','🚚','🚛','🚜','🦯','🦽','🦼','🛴','🚲','🛵','🏍️','🛺','🚨','🚔','🚍','🚘','🚖','🚡','🚠','🚟','🚃','🚋','🚞','🚝','🚄','🚅','🚈','🚂','🚆','🚇','🚊','🚉','✈️','🛫','🛬','🛩️','💺','🛰️','🚀','🛸','🚁','🛶','⛵','🚤','🛥️','🛳️','⛴️','🚢','⚓','⛽','🚧','🚦','🚥','🚏','🗺️','🗿','🗽','🗼','🏰','🏯','🏟️','🎡','🎢','🎠','⛲','⛱️','🏖️','🏝️','🏜️','🌋','⛰️','🏔️','🗻','🏕️','⛺','🏠','🏡','🏘️','🏚️','🏗️','🏭','🏢','🏬','🏣','🏤','🏥','🏦','🏨','🏪','🏫','🏩','💒','🏛️','⛪','🕌','🕍','🛕','🕋','⛩️','🛤️','🛣️','🗾','🎑','🏞️','🌅','🌄','🌠','🎇','🎆','🌇','🌆','🏙️','🌃','🌌','🌉','🌁',
    ],
  },
  {
    id: 'objects',
    label: 'OBJECTS',
    icon: '💡',
    emojis: [
      '⌚','📱','📲','💻','⌨️','🖥️','🖨️','🖱️','🖲️','🕹️','🗜️','💽','💾','💿','📀','📼','📷','📸','📹','🎥','📽️','🎞️','📞','☎️','📟','📠','📺','📻','🎙️','🎚️','🎛️','🧭','⏱️','⏲️','⏰','🕰️','⌛','⏳','📡','🔋','🔌','💡','🔦','🕯️','🪔','🧯','🛢️','💸','💵','💴','💶','💷','💰','💳','💎','⚖️','🧰','🔧','🔨','⚒️','🛠️','⛏️','🔩','⚙️','🧱','⛓️','🧲','🔫','💣','🧨','🪓','🔪','🗡️','⚔️','🛡️','🚬','⚰️','⚱️','🏺','🔮','📿','🧿','💈','⚗️','🔭','🔬','🕳️','🩹','🩺','💊','💉','🧬','🦠','🧫','🧪','🌡️','🧹','🧺','🧻','🚽','🚰','🚿','🛁','🛀','🧼','🪒','🧽','🧴','🛎️','🔑','🗝️','🚪','🪑','🛋️','🛏️','🛌','🧸','🖼️','🛍️','🛒','🎁','🎈','🎏','🎀','🎊','🎉','🎎','🏮','🎐','🧧','✉️','📩','📨','📧','💌',
    ],
  },
  {
    id: 'symbols',
    label: 'SYMBOLS & HEARTS',
    icon: '❤️',
    emojis: [
      '❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','☮️','✝️','☪️','🕉️','☸️','✡️','🔯','🕎','☯️','☦️','🛐','⛎','♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓','🆔','⚛️','🉑','☢️','☣️','📴','📳','🈶','🈚','🈸','🈺','🈷️','✴️','🆚','💮','🉐','㊙️','㊗️','🈴','🈵','🈹','禁止','🅰️','🅱️','🆎','🆑','🅾️','🆘','❌','⭕','🛑','⛔','📛','🚫','💯','💢','♨️','🚷','🚯','🚳','🚱','🔞','📵','🚭','❗','❕','❓','❔','‼️','⁉️','🔆','🔅','〽️','⚠️','🚸','🔱','⚜️','🔰','♻️','✅','🈯','💹','❇️','✳️','❎','🌐','💠','Ⓜ️','🌀','💤','🏧','🚾','♿','🅿️','🈳','🈂️','🛂','🛃','🛄','🛅','🚹','🚺','🚼','🚻','🚮','🎦','📶','🈁','🔣','ℹ️','🔤','🔡','🔠','🆖','🆗','🆙','🆒','🆕','🆓','0️⃣','1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟','🔢','#️⃣','*️⃣','⏏️','▶️','⏸️','⏯️','⏹️','⏺️','⏭️','⏮️','⏩','⏪','⏫','⏬','◀️','🔼','🔽','➡️','⬅️','⬆️','⬇️','↗️','↘️','↙️','↖️','↕️','↔️','↪️','↩️','⤴️','⤵️','🔀','🔁','🔂','🔄','🔃','🎵','🎶','➕','➖','➗','✖️','♾️','💲','💱','™️','©️','®️','👁️‍🗨️','🔚','🔙','🔛','🔝','🔜','〰️','➰','➿','✔️','☑️','🔘','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤','🔺','🔻','🔸','🔹','🔶','🔷','🔳','🔲','▪️','▫️','◾','◽','◼️','◻️','🟥','🟧','🟨','🟩','🟦','🟪','⬛','⬜','🟫','🔈','🔇','🔉','🔊','🔔','🔕','📣','📢','💬','💭','🗯️','♠️','♣️','♥️','♦️','🃏','🎴','🀄','🕐','🕑','🕒','🕓','🕔','🕕','🕖','🕗','🕘','🕙','🕚','🕛',
    ],
  },
  {
    id: 'flags',
    label: 'FLAGS',
    icon: '🏁',
    emojis: [
      '🏁','🚩','🎌','🏴','🏳️','🏳️‍🌈','🏴‍☠️','🇺🇸','🇬🇧','🇪🇺','🇨🇦','🇨🇭','🇯🇵','🇦🇺','🇳🇿','🇩🇪','🇫🇷','🇮🇹','🇪🇸','🇵🇹','🇨🇳','🇭🇰','🇸🇬','🇰🇷','🇮🇳','🇧🇷','🇲🇽','🇷🇺','🇿🇦','🇦🇪','🇸🇦','🇹🇷','🇨🇲','🇨🇮','🇸🇳','🇲🇦','🇩🇿','🇹🇳','🇳🇬','🇬🇭',
    ],
  },
];

export const TV_ICON_CATEGORIES = [
  {
    id: 'recent',
    label: 'RECENTLY USED',
    icon: '🕒',
    items: ['$'],
  },
  {
    id: 'gestures',
    label: 'GESTURES & SMILEYS',
    icon: '😊',
    items: ['👍', '👎', '👉', '👈', '👤', '👆', '👇', '😊', '😐', '☹️', '🧍', '👏', '🤝', '✌️'],
  },
  {
    id: 'symbols',
    label: 'SYMBOLS & FLAGS',
    icon: '⚑',
    items: [
      '⚑', '🏁', '🏴', '❤️', '★', '☆', '☑️', '✓', '✖',
      '⏻', '📶', '↻', '⟳', '◎', '📍', '☑', '⊕', '⊖',
      '✖', '❓', '✔', 'ℹ', '🎯', '⊗', '⊘', '🚫', '➕',
      '➖', '✳', '❗', '▲', '👁', '🗨', '💬', '♡', '✸',
      '◌', '●', '➤', '◯', '⚠️', '✅', '❌', '🛑', '⭐',
    ],
  },
  {
    id: 'nature',
    label: 'NATURE',
    icon: '🌙',
    items: ['🍃', '⚙️', '🌙', '🐞', '⚡', '☀️', '☁️', '🔥', '❄️', '🌈', '🌊'],
  },
  {
    id: 'currency',
    label: 'CURRENCY',
    icon: '₩',
    items: ['€', '£', '$', '₹', '¥', '₽', '₩', '₺', '₿'],
  },
  {
    id: 'objects',
    label: 'OBJECTS & ARROWS',
    icon: '💡',
    items: [
      '⬆️', '⬇️', '⬅️', '➡️', '↗️', '↘️', '↙️', '↖️', '↕️',
      '↔️', '💡', '🔒', '🔓', '🔔', '🔑', '🔍', '✂️', '✏️',
      '📊', '📈', '📉', '🏆', '🥇', '👑', '💎', '🚀', '🎉',
    ],
  },
];

export const TV_ICONS_LIST = TV_ICON_CATEGORIES.flatMap((c) => c.items);
