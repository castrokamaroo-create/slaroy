// Imagens de cada facção, recortadas dos prints da tela de escolha de
// reino enviados pelo usuário: bandeira, nome na fonte do jogo,
// território iluminado e os 3 ícones de Habilidade Divina.
// A ligação com o banco é pelo slug da facção (tabela factions).

import muspelheimBandeira from "./assets/faccoes/muspelheim-bandeira.webp";
import muspelheimNome from "./assets/faccoes/muspelheim-nome.png";
import muspelheimTerritorio from "./assets/faccoes/muspelheim-territorio.webp";
import muspelheimHabilidade1 from "./assets/faccoes/muspelheim-habilidade-1.webp";
import muspelheimHabilidade2 from "./assets/faccoes/muspelheim-habilidade-2.webp";
import muspelheimHabilidade3 from "./assets/faccoes/muspelheim-habilidade-3.webp";
import niflheimBandeira from "./assets/faccoes/niflheim-bandeira.webp";
import niflheimNome from "./assets/faccoes/niflheim-nome.png";
import niflheimTerritorio from "./assets/faccoes/niflheim-territorio.webp";
import niflheimHabilidade1 from "./assets/faccoes/niflheim-habilidade-1.webp";
import niflheimHabilidade2 from "./assets/faccoes/niflheim-habilidade-2.webp";
import niflheimHabilidade3 from "./assets/faccoes/niflheim-habilidade-3.webp";
import helheimBandeira from "./assets/faccoes/helheim-bandeira.webp";
import helheimNome from "./assets/faccoes/helheim-nome.png";
import helheimTerritorio from "./assets/faccoes/helheim-territorio.webp";
import helheimHabilidade1 from "./assets/faccoes/helheim-habilidade-1.webp";
import helheimHabilidade2 from "./assets/faccoes/helheim-habilidade-2.webp";
import helheimHabilidade3 from "./assets/faccoes/helheim-habilidade-3.webp";
import asgardBandeira from "./assets/faccoes/asgard-bandeira.webp";
import asgardNome from "./assets/faccoes/asgard-nome.png";
import asgardTerritorio from "./assets/faccoes/asgard-territorio.webp";
import asgardHabilidade1 from "./assets/faccoes/asgard-habilidade-1.webp";
import asgardHabilidade2 from "./assets/faccoes/asgard-habilidade-2.webp";
import asgardHabilidade3 from "./assets/faccoes/asgard-habilidade-3.webp";
import vanaheimBandeira from "./assets/faccoes/vanaheim-bandeira.webp";
import vanaheimNome from "./assets/faccoes/vanaheim-nome.png";
import vanaheimTerritorio from "./assets/faccoes/vanaheim-territorio.webp";
import vanaheimHabilidade1 from "./assets/faccoes/vanaheim-habilidade-1.webp";
import vanaheimHabilidade2 from "./assets/faccoes/vanaheim-habilidade-2.webp";
import vanaheimHabilidade3 from "./assets/faccoes/vanaheim-habilidade-3.webp";
import alfheimBandeira from "./assets/faccoes/alfheim-bandeira.webp";
import alfheimNome from "./assets/faccoes/alfheim-nome.png";
import alfheimTerritorio from "./assets/faccoes/alfheim-territorio.webp";
import alfheimHabilidade1 from "./assets/faccoes/alfheim-habilidade-1.webp";
import alfheimHabilidade2 from "./assets/faccoes/alfheim-habilidade-2.webp";
import alfheimHabilidade3 from "./assets/faccoes/alfheim-habilidade-3.webp";

export interface FactionImages {
  bandeira: string;
  nome: string;
  territorio: string;
  habilidades: [string, string, string];
}

const FACTION_IMAGES: Record<string, FactionImages> = {
  muspelheim: { bandeira: muspelheimBandeira, nome: muspelheimNome, territorio: muspelheimTerritorio, habilidades: [muspelheimHabilidade1, muspelheimHabilidade2, muspelheimHabilidade3] },
  niflheim: { bandeira: niflheimBandeira, nome: niflheimNome, territorio: niflheimTerritorio, habilidades: [niflheimHabilidade1, niflheimHabilidade2, niflheimHabilidade3] },
  helheim: { bandeira: helheimBandeira, nome: helheimNome, territorio: helheimTerritorio, habilidades: [helheimHabilidade1, helheimHabilidade2, helheimHabilidade3] },
  asgard: { bandeira: asgardBandeira, nome: asgardNome, territorio: asgardTerritorio, habilidades: [asgardHabilidade1, asgardHabilidade2, asgardHabilidade3] },
  vanaheim: { bandeira: vanaheimBandeira, nome: vanaheimNome, territorio: vanaheimTerritorio, habilidades: [vanaheimHabilidade1, vanaheimHabilidade2, vanaheimHabilidade3] },
  alfheim: { bandeira: alfheimBandeira, nome: alfheimNome, territorio: alfheimTerritorio, habilidades: [alfheimHabilidade1, alfheimHabilidade2, alfheimHabilidade3] },
};

export function factionImages(slug: string): FactionImages | null {
  return FACTION_IMAGES[slug] ?? null;
}
