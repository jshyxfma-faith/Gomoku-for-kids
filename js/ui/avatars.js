'use strict';

(function (root) {
  var Wuziqi = root.Wuziqi = root.Wuziqi || {};

  var AVATARS = {
    coach: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="猫头鹰教练">',
      '<circle cx="40" cy="40" r="38" fill="#FFF4DC" stroke="#E6B86A" stroke-width="3"/>',
      '<path d="M18 68 C20 53, 60 53, 62 68 C55 74, 25 74, 18 68 Z" fill="#C98A3E"/>',
      '<path d="M18 64 C14 55, 19 48, 25 53 C23 59, 22 64, 18 64 Z" fill="#B5752E"/>',
      '<path d="M62 64 C66 55, 61 48, 55 53 C57 59, 58 64, 62 64 Z" fill="#B5752E"/>',
      '<ellipse cx="40" cy="64" rx="13" ry="9" fill="#FFF9EC"/>',
      '<polygon points="21,29 22,14 33,23" fill="#C98A3E"/>',
      '<polygon points="24,26 24,18 30,23" fill="#F2D29B"/>',
      '<polygon points="59,29 58,14 47,23" fill="#C98A3E"/>',
      '<polygon points="56,26 56,18 50,23" fill="#F2D29B"/>',
      '<ellipse cx="40" cy="39" rx="21" ry="19" fill="#D99B4E"/>',
      '<path d="M23 39 C23 28, 37 26, 40 35 C43 26, 57 28, 57 39 C57 49, 46 53, 40 50 C34 53, 23 49, 23 39 Z" fill="#FFF4DE"/>',
      '<circle cx="31.5" cy="38.5" r="7.5" fill="#FFFFFF" stroke="#4A3520" stroke-width="2.4"/>',
      '<circle cx="48.5" cy="38.5" r="7.5" fill="#FFFFFF" stroke="#4A3520" stroke-width="2.4"/>',
      '<line x1="39" y1="38.5" x2="41" y2="38.5" stroke="#4A3520" stroke-width="2.4"/>',
      '<line x1="24" y1="37" x2="20" y2="35.5" stroke="#4A3520" stroke-width="2" stroke-linecap="round"/>',
      '<line x1="56" y1="37" x2="60" y2="35.5" stroke="#4A3520" stroke-width="2" stroke-linecap="round"/>',
      '<circle cx="31.5" cy="38.5" r="2.8" fill="#2E2115"/>',
      '<circle cx="48.5" cy="38.5" r="2.8" fill="#2E2115"/>',
      '<circle cx="32.5" cy="37.5" r="1" fill="#FFFFFF"/>',
      '<circle cx="49.5" cy="37.5" r="1" fill="#FFFFFF"/>',
      '<circle cx="25.5" cy="45" r="2.8" fill="#F6A58A" opacity="0.55"/>',
      '<circle cx="54.5" cy="45" r="2.8" fill="#F6A58A" opacity="0.55"/>',
      '<polygon points="36.5,44 43.5,44 40,50.5" fill="#F29F3D" stroke="#D97F1F" stroke-width="0.9" stroke-linejoin="round"/>',
      '<path d="M27 56 C33 59, 47 59, 53 56 L51 61 C45 63, 35 63, 29 61 Z" fill="#4E8A5E"/>',
      '<polygon points="40,59 31,54.5 31,63.5" fill="#4E8A5E"/>',
      '<polygon points="40,59 49,54.5 49,63.5" fill="#4E8A5E"/>',
      '<circle cx="40" cy="59" r="3" fill="#68A878"/>',
      '</svg>'
    ].join(''),

    bunny: [
      '<svg viewBox="0 0 80 80" role="img" aria-label="萌萌小兔">',
      '<circle cx="40" cy="40" r="38" fill="#FFF0F4" stroke="#F2A9BC" stroke-width="3"/>',
      '<ellipse cx="29" cy="21" rx="6.8" ry="15" transform="rotate(-10 29 21)" fill="#FFFFFF" stroke="#E5CAD1" stroke-width="1.5"/>',
      '<ellipse cx="29.5" cy="22" rx="3.4" ry="10.2" transform="rotate(-10 29.5 22)" fill="#F9C1CE"/>',
      '<ellipse cx="51" cy="21" rx="6.8" ry="15" transform="rotate(10 51 21)" fill="#FFFFFF" stroke="#E5CAD1" stroke-width="1.5"/>',
      '<ellipse cx="50.5" cy="22" rx="3.4" ry="10.2" transform="rotate(10 50.5 22)" fill="#F9C1CE"/>',
      '<circle cx="40" cy="46" r="19.5" fill="#FFFFFF" stroke="#E5CAD1" stroke-width="1.5"/>',
      '<circle cx="32" cy="43" r="2.7" fill="#36262A"/>',
      '<circle cx="48" cy="43" r="2.7" fill="#36262A"/>',
      '<circle cx="32.9" cy="42.1" r="0.95" fill="#FFFFFF"/>',
      '<circle cx="48.9" cy="42.1" r="0.95" fill="#FFFFFF"/>',
      '<circle cx="25.5" cy="49" r="3.4" fill="#F8A6B8" opacity="0.65"/>',
      '<circle cx="54.5" cy="49" r="3.4" fill="#F8A6B8" opacity="0.65"/>',
      '<polygon points="37.2,48.5 42.8,48.5 40,51.8" fill="#F0839C"/>',
      '<path d="M36 54 Q38 56.8 40 54.4 Q42 56.8 44 54" fill="none" stroke="#9E5668" stroke-width="2" stroke-linecap="round"/>',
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
