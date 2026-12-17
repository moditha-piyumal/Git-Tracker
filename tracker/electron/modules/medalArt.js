// Original shield artwork from the Git Tracker medal preview. Only static SVG
// fragments live here. The tracker owns milestone names, thresholds and dates.
const artwork = {
	10000: {
		gem: "#65e6ab", tier: 1,
		icon: '<path d="M80 106V79Q58 80 56 59Q75 58 80 73Q80 51 105 49Q106 74 84 77M68 105H92" fill="none" stroke-width="5"/><path d="M58 84L48 92L58 100M102 84L112 92L102 100" fill="none"/>',
	},
	20000: {
		gem: "#ff9e50", tier: 2,
		icon: '<path d="M58 97L90 65L96 71L64 104Q57 105 58 97ZM69 57L80 46L108 74L97 85L90 78L93 75L79 61L76 64Z"/><path d="M51 77L62 66M88 108L104 92" fill="none" stroke-width="4"/>',
	},
	100000: {
		gem: "#6fcdff", tier: 3,
		icon: '<path d="M54 51L66 55L99 93L95 97L58 65ZM106 51L94 55L61 93L65 97L102 65Z"/><path d="M56 83L74 101M104 83L86 101M54 103L63 94M106 103L97 94" stroke-width="5"/><path d="M80 48L84 55L80 62L76 55Z"/>',
	},
	200000: {
		gem: "#a8acff", tier: 4,
		icon: '<path d="M56 99L61 76H99L104 99ZM58 75L55 56H66V65H75V51H85V65H94V56H105L102 75Z"/><path d="M74 101V92Q80 80 86 92V101" fill="#18131d" stroke="#18131d"/><path d="M54 103H106M60 77H100" fill="none" stroke-width="3"/>',
	},
	400000: {
		gem: "#ff6440", tier: 5,
		icon: '<path d="M78 107C43 98 58 69 66 64Q64 75 71 76Q83 65 75 44Q99 55 92 77Q101 73 102 65Q117 95 86 107Q99 94 83 77Q84 88 76 92Q71 96 78 107Z"/>',
	},
	1000000: {
		gem: "#ffc341", tier: 6,
		icon: '<path d="M51 64L67 76L80 54L93 76L109 64L100 91H60Z"/><path d="M61 98H99" stroke-width="5"/><path fill="#18131d" stroke="#18131d" d="M80 67L86 79L80 86L74 79Z"/><circle cx="50" cy="58" r="3"/><circle cx="110" cy="58" r="3"/><circle cx="80" cy="46" r="3"/>',
	},
	2000000: {
		gem: "#ff5369", tier: 7,
		icon: '<path d="M61 106Q65 92 82 85L68 84L54 93L51 80L71 62L62 47L81 57L97 45L94 60L110 63L98 71L109 82L96 81Q105 96 90 109L86 95Z"/><path d="M69 75L84 66L81 74Z" fill="#18131d" stroke="#18131d"/><path d="M62 86L68 86" fill="#18131d" stroke="#18131d" stroke-width="3"/>',
	},
	3000000: {
		gem: "#51e4e4", tier: 8,
		icon: '<path d="M55 78Q54 50 80 50Q106 50 105 78L96 72L80 80L64 72ZM56 80L71 87L70 105L57 95ZM104 80L89 87L90 105L103 95ZM78 85H82L80 105Z"/><path d="M80 50V68" fill="#18131d" stroke="#18131d" stroke-width="4"/><path d="M71 44Q80 40 89 44" fill="none" stroke-width="4"/>',
	},
	4000000: {
		gem: "#d399ff", tier: 9,
		icon: '<path d="M80 78C48 36 40 114 76 83L84 73C120 42 112 120 80 78Z" fill="none" stroke-width="6"/><path d="M80 44L83 54L92 57L83 60L80 69L77 60L68 57L77 54ZM80 94L85 101L80 109L75 101Z"/>',
	},
	5000000: {
		gem: "#ffdb74", tier: 10,
		icon: '<path d="M80 42L86 57L100 52L94 68H66L60 52L74 57ZM78 74L56 103H67L80 87L93 103H104L82 74Z"/><path d="M57 72L48 81L54 87M103 72L112 81L106 87" fill="none" stroke-width="4"/><path d="M80 94L85 101L80 109L75 101Z"/>',
	},
};

const bronze = ["#ffbd8b", "#c7794f", "#753f24"];
const silver = ["#d8e8ff", "#7897b4", "#334560"];
const gold = ["#ffe09c", "#cd8124", "#704010"];
let sequence = 0;

function shieldSVG(threshold) {
	const { tier, gem, icon } = artwork[threshold];
	const [edge, mid, low] = tier <= 2 ? bronze : tier <= 4 ? silver : gold;
	// Each shield needs its own gradients and clip path, even when the same
	// medal appears in the header, the gallery and the announcement together.
	const id = "shield-" + (++sequence) + "-";
	const ref = key => "url(#" + id + key + ")";
	const metal = ref("m"), core = ref("core"), light = ref("l");
	const shield = "M80 15L132 39L127 89Q123 119 80 141Q37 119 33 89L28 39Z";
	const wings = tier <= 2 ? "" : tier <= 5 ? '<path d="M34 59L9 44L17 65L36 79ZM36 85L16 71L25 91L40 98Z"/>':'<path d="M31 53L3 30L8 52L34 73ZM34 79L9 59L16 79L36 93ZM39 98L19 85L29 102L46 111Z"/>';
	const jewel = '<path d="M80 7L90 18L80 31L70 18Z" fill="'+metal+'"/><path d="M80 11L86 18L80 26L74 18Z" fill="'+gem+'" stroke="#482708" stroke-width="1.5"/><path d="M80 12V18H75Z" fill="#fffadf"/>';
	const laurels = Array.from({length:5},(_,n)=>'<path transform="rotate('+(-n*11)+' 80 79)" d="M64 132Q54 124 45 125Q51 135 64 132Z"/>').join("");
	return '<svg class="shield" stroke="none" viewBox="0 0 160 160" aria-hidden="true"><defs>'+
		'<linearGradient id="'+id+'m" x1=".1" x2=".8" y2="1"><stop stop-color="'+mid+'"/><stop offset=".23" stop-color="#fff9dc"/><stop offset=".4" stop-color="'+edge+'"/><stop offset=".58" stop-color="'+low+'"/><stop offset=".77" stop-color="'+edge+'"/><stop offset="1" stop-color="'+mid+'"/></linearGradient>'+
		'<linearGradient id="'+id+'l" x2=".3" y2="1"><stop stop-color="#fffde3"/><stop offset=".54" stop-color="'+edge+'"/><stop offset="1" stop-color="'+mid+'"/></linearGradient>'+
		'<radialGradient id="'+id+'core" cx=".47" cy=".36" r=".68"><stop stop-color="'+gem+'" stop-opacity=".43"/><stop offset=".74" stop-color="'+gem+'" stop-opacity=".09"/><stop offset="1" stop-color="#080911"/></radialGradient>'+
		'<clipPath id="'+id+'clip"><path d="'+shield+'"/></clipPath></defs>'+
		'<g fill="'+metal+'" stroke="#241d19" stroke-width="1.2">'+wings+'<g transform="translate(160 0) scale(-1 1)">'+wings+'</g></g>'+
		'<path d="'+shield+'" fill="'+metal+'" stroke="'+edge+'" stroke-width="1.4"/>'+
		'<path d="'+shield+'" transform="translate(6.4 6.2) scale(.92)" fill="#0e111c" stroke="'+low+'" stroke-width="2"/>'+
		'<path d="'+shield+'" transform="translate(11.2 10.8) scale(.86)" fill="'+core+'" stroke="'+gem+'" stroke-width="1.7"/>'+
		'<path d="M40 46L80 28 120 46 80 122Z" fill="'+gem+'" opacity=".08"/>'+
		'<g fill="'+light+'" stroke="'+edge+'" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'+icon+'</g>'+
		'<g fill="'+metal+'">'+laurels+'<g transform="translate(160 0) scale(-1 1)">'+laurels+'</g></g>'+
		(tier > 4 ? jewel:'<path d="M80 22L85 27L80 32L75 27Z" fill="'+gem+'"/>')+
		'<g fill="'+gem+'"><path d="M80 115L85 120L80 125L75 120Z"/><circle cx="46" cy="50" r="2"/><circle cx="114" cy="50" r="2"/></g>'+
		(tier > 5 ? '<path d="M66 133L80 141L94 133L80 152Z" fill="'+metal+'"/><path d="M80 137L85 141L80 147L75 141Z" fill="'+gem+'"/>':'')+
		'<g clip-path="'+ref("clip")+'"><path class="medal-glint" opacity="0" d="M47 0H74L118 160H91Z" fill="#fffad3"/></g></svg>';
}

module.exports = { artwork, shieldSVG };
