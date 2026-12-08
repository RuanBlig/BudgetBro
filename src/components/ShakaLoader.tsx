import { useEffect, useState } from 'react';

/** Fun facts shown while the AI reads statements. Keep them short, true and family-friendly. */
const FACTS = [
  'South Africa has three capital cities: Pretoria, Cape Town and Bloemfontein.',
  'South Africa has 12 official languages, including South African Sign Language since 2023.',
  "The world's first human heart transplant was done at Groote Schuur Hospital in Cape Town in 1967.",
  'Vilakazi Street in Soweto was home to two Nobel Peace Prize winners: Nelson Mandela and Desmond Tutu.',
  'Table Mountain is one of the New 7 Wonders of Nature.',
  'Rooibos grows naturally only in the Cederberg area of the Western Cape.',
  'The Cape Floral Kingdom is the smallest of the world\'s six plant kingdoms, but one of the richest.',
  'The Cradle of Humankind near Johannesburg has given the world some of its most important human fossils.',
  'The springbok is our national animal, and the king protea is our national flower.',
  'The blue crane, our national bird, is found almost only in South Africa.',
  'Bunny chow, a hollowed-out loaf filled with curry, was born in Durban.',
  'African penguins waddle around Boulders Beach near Simon\'s Town.',
  'Tugela Falls in the Drakensberg is one of the tallest waterfalls in the world.',
  'The Big Hole in Kimberley is one of the largest holes ever dug by hand.',
  'In 2010, South Africa hosted the first FIFA World Cup on African soil.',
  'The Springboks have won the Rugby World Cup four times: 1995, 2007, 2019 and 2023.',
  'The Kreepy Krauly pool cleaner was invented in South Africa.',
  'Dolosse, the concrete blocks that protect harbours worldwide, were invented in East London.',
  'Mapungubwe in Limpopo was the centre of a powerful kingdom about 800 years ago.',
  'The Big Five (lion, leopard, rhino, elephant and buffalo) feature on our rand banknotes.',
];

const shuffled = () => [...FACTS].sort(() => Math.random() - 0.5);

export function ShakaLoader({ title }: { title: string }) {
  const [facts] = useState(shuffled);
  const [i, setI] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const t = setInterval(() => {
      setVisible(false);
      setTimeout(() => { setI((n) => (n + 1) % facts.length); setVisible(true); }, 400);
    }, 7000);
    return () => clearInterval(t);
  }, [facts.length]);

  return (
    <div className="flex flex-col items-center py-12 text-center">
      <style>{`
        @keyframes shaka { 0%, 100% { transform: rotate(-18deg); } 50% { transform: rotate(18deg); } }
        .shaka { animation: shaka 0.9s ease-in-out infinite; transform-origin: 50% 85%; }
        @media (prefers-reduced-motion: reduce) { .shaka { animation: none; } }
      `}</style>
      <img src="/logo.png" alt="" className="shaka h-24 w-24 object-contain drop-shadow-md" />
      <p className="mt-5 text-lg font-bold">{title}</p>
      <p className="mt-1 text-sm text-neutral-500">Hang tight, this usually takes 20 to 60 seconds. Please keep this window open.</p>

      <div className="mt-8 w-full max-w-md rounded-2xl border border-gold/40 bg-gold/10 px-5 py-4">
        <p className="text-xs font-bold uppercase tracking-wider text-[#B7791F]">Lekker fact</p>
        <p className={`mt-1.5 min-h-[3rem] text-sm text-ink transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`} aria-live="polite">
          {facts[i]}
        </p>
      </div>
    </div>
  );
}
