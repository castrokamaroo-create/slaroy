# Modelo base — imagem de território (aprovado por Kam, 2026-12-27)

Referência aprovada: **Terra da Gênese (Niflheim)**
`fonte/src/assets/territorios/niflheim/terra-da-genese-niflheim.png`
(217×115, PNG transparente) — aplicada no pin, na posição certa do mapa.
Toda imagem de local novo segue este padrão, facção por facção.

## Padrão

1. **Print separado de cada local**, bem de perto/zoom — nada de recortar
   de print geral da facção.
2. **Recorte só do castelo + bandeira**, inteiros, centrados.
3. **PNG transparente**, sem fundo quadrado.
4. **Sem stroke/borda/sombra** e sem cantos arredondados no pin/miniatura.
5. **Proporção original do sprite**, sem esticar/achatar
   (`object-contain`); resolução nativa do print, sem upscale borrado.
6. **Fora do recorte**: etiqueta de nome, número de nível, escudo,
   campo protetor, poring na carroça, timer, chat e qualquer texto extra.
7. **Sem quadradinho/selo vermelho** (selo de nível) nos pins com imagem
   nem nas miniaturas. Losango dos territórios ainda sem imagem mantém
   o nível dentro.
8. **Posição certa no mapa**: pin encaixado no local correspondente;
   conferir em prévia (mapa inteiro + zoom da facção) antes de aprovar.
9. **Nome do local no mapa**, abaixo da imagem: caixa preta com leve
   transparência (`bg-black/55`), fonte branca **pequena** (9px na escala
   do mapa), **centralizada na caixa e com a imagem** — não seguir a
   etiqueta do print do jogo. Vale para todo local com imagem, em
   qualquer zoom; local ainda sem imagem (losango neutro, **sem círculo
   vermelho**) mostra o nome ao aproximar o mapa.
10. Conferir bordas em fundo escuro e sobre o mapa — sem poluição branca,
    sem comer bandeira/base no recorte transparente.
11. **Subida pra WEB só** quando Kam falar “atualize essa versão para a WEB”.

## Estado

- ✅ Terra da Gênese (Niflheim): modelo aplicado e aprovado.
- ✅ Niflheim (2026-12-27): Fronteira, Cânion, Planícies, Niflheim
  Oeste, Ruínas de Al De Baran, Floresta e Templo Subaquático recortados
  dos prints separados no padrão, com nome em caixa preta translúcida.
  Aguardando aprovação da prévia; não subiu pra WEB.
- ⏳ Niflheim Leste: sem print separado ainda.
- ❌ Al De Baran (cidade): **não existe** (Kam, 2026-12-27) — removida
  do mapa/seed/SQL (75 territórios); Ruínas de Al De Baran fica.
- ⏳ Demais facções: aguardando prints separados; até lá, losango limpo.
- ✅ Mapa clean do vídeo (2026-12-27, 68s): frames registrados/mosaico,
  posições reais dos 75 territórios dos 6 reinos + recursos/núcleo,
  sem poring de caravana, sem nomes vermelhos (nome em caixa preta
  translúcida, fonte branca), bandeiras/nomes de facção fora do limite
  removidos. Base nova `mapa-clean-video.webp` (2502×1738). Prévias:
  `previa-niflheim-video.png`, `previa-mapa-clean-video.png`.
  Aguardando aprovação; não subiu pra WEB.
  ⚠️ No vídeo existe **Al De Baran** (nível 4) no centro roxo, ao sul
  das Ruínas — fora de Niflheim. Não recriado no seed (75) até Kam
  confirmar; com ele seriam 76.

## Atualização 2026-12-27 (noite) — editor manual
Kam mandou retirar todas as imagens de território do projeto e
preservar só o mapa geral em alta definição (3840×2170) como base.
Imagem no mapa agora só a que ele colocar manualmente: aba Mapa
(cargo Guerra) → "Adicionar item ao mapa" → toca no local → escolhe
PNG, nome e tamanho → Salvar. Clicar num item: editar, mover,
remover. Salva no Supabase (`gw_map_items`, rodar schema.sql novo)
ou, enquanto a tabela não existir, no localStorage do aparelho.
PNGs dos terrenos de Niflheim sem nome: zip separado
`terrenos-niflheim-png.zip` (upscale 4x dos recortes ~200px).
