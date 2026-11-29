import concert from '@/assets/cult-concert.jpg';
import dance from '@/assets/cult-dance.jpg';
import fashion from '@/assets/cult-fashion.jpg';
import drama from '@/assets/cult-drama.jpg';
import mumbai from '@/assets/mumbai-night.jpg';

export const images = { concert, dance, fashion, drama, mumbai };
export const worlds = [
  { id: 'music', name: 'MUSIC', title: 'THE NOISE', image: concert, number: '01', copy: 'Some nights are meant to be heard. Others are meant to shake your soul.', cta: 'FEEL THE NOISE', detail: 'Live music. Unfiltered voices. A crowd that sings every word back.' },
  { id: 'dance', name: 'DANCE', title: 'THE BODY', image: dance, number: '02', copy: 'Don’t watch the rhythm. Become it.', cta: 'MOVE WITH US', detail: 'Dance battles, expressive movement, and a stage that belongs to the fearless.' },
  { id: 'fashion', name: 'FASHION', title: 'THE STATEMENT', image: fashion, number: '03', copy: 'Not dressed to impress. Dressed to disrupt.', cta: 'OWN THE RUNWAY', detail: 'Avant-garde showcases. Original silhouettes. Style that has something to say.' },
  { id: 'drama', name: 'DRAMA', title: 'THE CHAOS', image: drama, number: '04', copy: 'Every stage has a story. This one refuses to behave.', cta: 'TAKE THE STAGE', detail: 'Theatre, untamed characters, and stories that stay with you after the curtain falls.' },
];
export type World = (typeof worlds)[number];
export const memories = [
  { image: concert, label: 'THE NIGHT / THE NOISE', caption: 'The night the entire crowd became the stage.' },
  { image: dance, label: 'THE MOVEMENT / THE MOMENT', caption: 'That one performance nobody stopped talking about.' },
  { image: fashion, label: 'THE LOOK / THE LEGACY', caption: 'Some moments don’t fit in stories. But we tried.' },
  { image: drama, label: 'THE STAGE / THE STORY', caption: 'Walked in as strangers. Left with a thousand memories.' },
];