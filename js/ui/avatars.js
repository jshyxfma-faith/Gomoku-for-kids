'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};

  var AVATARS = {
    coach: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="教练">',
      '<circle cx="40" cy="40" r="38" fill="#FFF1D6" stroke="#E7B86E" stroke-width="3"/>',
      '<path d="M18 69 C21 55, 59 55, 62 69" fill="#4A7C59"/>',
      '<path d="M31 58 L40 66 L49 58" fill="#FFFDF8"/>',
      '<circle cx="40" cy="39" r="18" fill="#FFD9B3"/>',
      '<path d="M22 36 C22 22, 58 22, 58 36 C53 29, 27 29, 22 36 Z" fill="#4E3829"/>',
      '<circle cx="33" cy="39" r="6" fill="none" stroke="#3D2C20" stroke-width="2.2"/>',
      '<circle cx="47" cy="39" r="6" fill="none" stroke="#3D2C20" stroke-width="2.2"/>',
      '<line x1="39" y1="39" x2="41" y2="39" stroke="#3D2C20" stroke-width="2.2"/>',
      '<circle cx="33" cy="39" r="2" fill="#2D2018"/>',
      '<circle cx="47" cy="39" r="2" fill="#2D2018"/>',
      '<circle cx="27" cy="44" r="3" fill="#F99F8C" opacity="0.65"/>',
      '<circle cx="53" cy="44" r="3" fill="#F99F8C" opacity="0.65"/>',
      '<path d="M34 48 Q40 53 46 48" fill="none" stroke="#8C4A32" stroke-width="2.4" stroke-linecap="round"/>',
      '</svg>'
    ].join(''),

    bear: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="迷糊小熊">',
      '<circle cx="40" cy="40" r="38" fill="#EAF4E8" stroke="#99C794" stroke-width="3"/>',
      '<circle cx="22" cy="24" r="9" fill="#B57A4B"/>',
      '<circle cx="22" cy="24" r="5" fill="#F0C7A1"/>',
      '<circle cx="58" cy="24" r="9" fill="#B57A4B"/>',
      '<circle cx="58" cy="24" r="5" fill="#F0C7A1"/>',
      '<circle cx="40" cy="43" r="21" fill="#C48756"/>',
      '<ellipse cx="40" cy="49" rx="11" ry="9" fill="#F7DEC1"/>',
      '<circle cx="31" cy="39" r="2.6" fill="#2F2017"/>',
      '<circle cx="49" cy="39" r="2.6" fill="#2F2017"/>',
      '<circle cx="31.8" cy="38.2" r="0.9" fill="#FFFFFF"/>',
      '<circle cx="49.8" cy="38.2" r="0.9" fill="#FFFFFF"/>',
      '<ellipse cx="40" cy="46" rx="4" ry="2.8" fill="#4A2E1E"/>',
      '<path d="M36 52 Q40 56 44 52" fill="none" stroke="#4A2E1E" stroke-width="2.2" stroke-linecap="round"/>',
      '<circle cx="26" cy="45" r="3.2" fill="#F49B8C" opacity="0.6"/>',
      '<circle cx="54" cy="45" r="3.2" fill="#F49B8C" opacity="0.6"/>',
      '</svg>'
    ].join(''),

    fox: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="机灵小狐">',
      '<circle cx="40" cy="40" r="38" fill="#FFF0E3" stroke="#F0A572" stroke-width="3"/>',
      '<polygon points="19,35 23,14 36,27" fill="#EA7B39"/>',
      '<polygon points="22,31 24,18 32,27" fill="#FFE6CF"/>',
      '<polygon points="61,35 57,14 44,27" fill="#EA7B39"/>',
      '<polygon points="58,31 56,18 48,27" fill="#FFE6CF"/>',
      '<ellipse cx="40" cy="44" rx="22" ry="18" fill="#F08642"/>',
      '<path d="M19 45 Q29 39 40 56 Q51 39 61 45 Q56 61 40 62 Q24 61 19 45 Z" fill="#FFF8EF"/>',
      '<circle cx="31" cy="40" r="2.7" fill="#2A1D17"/>',
      '<circle cx="49" cy="40" r="2.7" fill="#2A1D17"/>',
      '<circle cx="31.8" cy="39.2" r="0.9" fill="#FFFFFF"/>',
      '<circle cx="49.8" cy="39.2" r="0.9" fill="#FFFFFF"/>',
      '<ellipse cx="40" cy="49" rx="3.4" ry="2.4" fill="#2A1D17"/>',
      '<path d="M36 54 Q40 57 44 54" fill="none" stroke="#8C4828" stroke-width="2" stroke-linecap="round"/>',
      '</svg>'
    ].join(''),

    panda: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="沉稳熊猫">',
      '<circle cx="40" cy="40" r="38" fill="#E6F5EE" stroke="#76BA99" stroke-width="3"/>',
      '<circle cx="22" cy="24" r="8.5" fill="#2D2D32"/>',
      '<circle cx="58" cy="24" r="8.5" fill="#2D2D32"/>',
      '<circle cx="40" cy="43" r="21" fill="#FFFFFF" stroke="#D9E2DC" stroke-width="1.5"/>',
      '<ellipse cx="30" cy="40" rx="6.2" ry="7.4" transform="rotate(-15 30 40)" fill="#2D2D32"/>',
      '<ellipse cx="50" cy="40" rx="6.2" ry="7.4" transform="rotate(15 50 40)" fill="#2D2D32"/>',
      '<circle cx="31" cy="39" r="2.3" fill="#FFFFFF"/>',
      '<circle cx="49" cy="39" r="2.3" fill="#FFFFFF"/>',
      '<circle cx="31" cy="39" r="1.2" fill="#1D1D22"/>',
      '<circle cx="49" cy="39" r="1.2" fill="#1D1D22"/>',
      '<ellipse cx="40" cy="47" rx="3.6" ry="2.4" fill="#2D2D32"/>',
      '<path d="M36 52 Q40 55.5 44 52" fill="none" stroke="#2D2D32" stroke-width="2" stroke-linecap="round"/>',
      '<circle cx="24" cy="48" r="3" fill="#F5A3A3" opacity="0.65"/>',
      '<circle cx="56" cy="48" r="3" fill="#F5A3A3" opacity="0.65"/>',
      '</svg>'
    ].join(''),

    owl: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="大师猫头鹰">',
      '<circle cx="40" cy="40" r="38" fill="#EFEAFA" stroke="#9B87D4" stroke-width="3"/>',
      '<polygon points="20,28 24,15 33,24" fill="#6F5B9E"/>',
      '<polygon points="60,28 56,15 47,24" fill="#6F5B9E"/>',
      '<circle cx="40" cy="43" r="20" fill="#7D69AE"/>',
      '<ellipse cx="40" cy="52" rx="13" ry="10" fill="#EAE2FA"/>',
      '<circle cx="31" cy="38" r="8.2" fill="#FFFDF7" stroke="#D9A84E" stroke-width="2.4"/>',
      '<circle cx="49" cy="38" r="8.2" fill="#FFFDF7" stroke="#D9A84E" stroke-width="2.4"/>',
      '<line x1="39.2" y1="38" x2="40.8" y2="38" stroke="#D9A84E" stroke-width="2.4"/>',
      '<circle cx="31" cy="38" r="3" fill="#27203B"/>',
      '<circle cx="49" cy="38" r="3" fill="#27203B"/>',
      '<circle cx="32" cy="37" r="1" fill="#FFFFFF"/>',
      '<circle cx="50" cy="37" r="1" fill="#FFFFFF"/>',
      '<polygon points="36,44 44,44 40,51" fill="#F29F3D"/>',
      '</svg>'
    ].join(''),

    kid: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="小棋手">',
      '<circle cx="40" cy="40" r="38" fill="#E7F3FF" stroke="#75B5F0" stroke-width="3"/>',
      '<path d="M18 69 C22 55, 58 55, 62 69" fill="#F06B59"/>',
      '<circle cx="40" cy="40" r="17.5" fill="#FFE0C2"/>',
      '<path d="M22 36 C22 20, 58 20, 58 36 C54 27, 45 25, 40 28 C34 25, 25 27, 22 36 Z" fill="#3B2B22"/>',
      '<circle cx="33" cy="40" r="2.5" fill="#261B15"/>',
      '<circle cx="47" cy="40" r="2.5" fill="#261B15"/>',
      '<circle cx="33.8" cy="39.2" r="0.8" fill="#FFFFFF"/>',
      '<circle cx="47.8" cy="39.2" r="0.8" fill="#FFFFFF"/>',
      '<circle cx="27" cy="45" r="3.2" fill="#F79489" opacity="0.7"/>',
      '<circle cx="53" cy="45" r="3.2" fill="#F79489" opacity="0.7"/>',
      '<path d="M33 49 Q40 55 47 49" fill="none" stroke="#9C4B36" stroke-width="2.4" stroke-linecap="round"/>',
      '</svg>'
    ].join(''),

    parent: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="陪练家长">',
      '<circle cx="40" cy="40" r="38" fill="#FDF0EB" stroke="#E49E88" stroke-width="3"/>',
      '<path d="M17 69 C21 55, 59 55, 63 69" fill="#5D8AA8"/>',
      '<circle cx="40" cy="39" r="17.5" fill="#FFD9BD"/>',
      '<path d="M21 38 C21 19, 59 19, 59 38 C55 27, 25 27, 21 38 Z" fill="#5B3F31"/>',
      '<path d="M29 38 Q33 35 37 38" fill="none" stroke="#2D1F18" stroke-width="2.2" stroke-linecap="round"/>',
      '<path d="M43 38 Q47 35 51 38" fill="none" stroke="#2D1F18" stroke-width="2.2" stroke-linecap="round"/>',
      '<circle cx="27" cy="44" r="3" fill="#F79B8E" opacity="0.6"/>',
      '<circle cx="53" cy="44" r="3" fill="#F79B8E" opacity="0.6"/>',
      '<path d="M34 48 Q40 53 46 48" fill="none" stroke="#9B4D38" stroke-width="2.3" stroke-linecap="round"/>',
      '</svg>'
    ].join('')
  };

  function getSVG(id) {
    if (id && Object.prototype.hasOwnProperty.call(AVATARS, id)) {
      return AVATARS[id];
    }
    return AVATARS.kid;
  }

  Wuziqi.Avatars = {
    getSVG: getSVG,
    IDS: Object.keys(AVATARS)
  };
})(globalThis);
