// What most people would say first for the prompts that come from Wikidata (bank4.ts), most common
// first. These go in front of the Wikidata list, which is ordered by how widely known each item is
// and not by what comes to mind first.
export const HEADS4 = `
## Movies | Name a movie
titanic; star wars; avatar; the lion king; frozen; jaws; the avengers/avengers; harry potter; toy story; shrek; jurassic park; the godfather/godfather; finding nemo; spider-man/spiderman; home alone; the dark knight; forrest gump; barbie; e.t./et the extra terrestrial; back to the future; rocky; the wizard of oz/wizard of oz; inception; up; cars; the matrix/matrix

## Movies | Name an animated movie
frozen; the lion king/lion king; toy story; shrek; finding nemo; moana; up; cars; aladdin; coco; inside out; the little mermaid/little mermaid; despicable me; zootopia; ratatouille; tangled; encanto; beauty and the beast; minions; kung fu panda; madagascar; ice age; the incredibles/incredibles; monsters inc/monsters, inc.; spirited away; how to train your dragon

## Movies | Name a science fiction movie
star wars; avatar; the matrix/matrix; interstellar; inception; e.t./et the extra terrestrial; jurassic park; back to the future; alien; the terminator/terminator; blade runner; dune; star trek; independence day; war of the worlds; men in black; wall-e/wall e; gravity; the martian; avengers; transformers; 2001: a space odyssey/2001 a space odyssey; tron; close encounters of the third kind; arrival; planet of the apes

## TV | Name a TV show
friends; the office; stranger things; game of thrones; breaking bad; the simpsons/simpsons; spongebob squarepants/spongebob; grey's anatomy/greys anatomy; family guy; the walking dead/walking dead; seinfeld; squid game; wednesday; south park; the big bang theory/big bang theory; bluey; modern family; how i met your mother; the bachelor/bachelor; survivor; peppa pig; the mandalorian/mandalorian; ted lasso; the sopranos/sopranos; succession; american idol; supernatural; the crown

## Games | Name a video game
minecraft; fortnite; roblox; mario kart; grand theft auto/gta/gta 5/gta v/grand theft auto v; call of duty/cod; super mario bros/super mario; pac-man/pacman; tetris; pokemon; the legend of zelda/zelda; fifa/ea fc; among us; animal crossing; sonic the hedgehog/sonic; halo; overwatch; league of legends/lol; rocket league; candy crush; madden; red dead redemption; the sims/sims; angry birds; valorant; apex legends; elden ring

## Music | Name a song
happy birthday; bohemian rhapsody; shake it off; thriller; bad guy; despacito; blinding lights; hey jude; imagine; let it go; shape of you; billie jean; sweet caroline; baby; uptown funk; hotel california; yesterday; dancing queen; old town road; someone like you; rolling in the deep; anti-hero; hello; stairway to heaven; jingle bells; smells like teen spirit; take on me; don't stop believin/dont stop believing

## Music | Name an album
thriller; abbey road; 1989; the dark side of the moon/dark side of the moon; back in black; rumours; 21; sgt. pepper's lonely hearts club band/sgt peppers; nevermind; folklore; midnights; lover; reputation; the eras tour; renaissance; lemonade; the wall; hotel california; purple rain; born in the usa; 25; red; fearless; good kid maad city/good kid, m.a.a.d city; to pimp a butterfly; the white album/white album

## Books | Name a novel
harry potter; to kill a mockingbird; the great gatsby/great gatsby; 1984/nineteen eighty-four; pride and prejudice; the hunger games/hunger games; the hobbit/hobbit; the lord of the rings/lord of the rings; the catcher in the rye/catcher in the rye; moby dick/moby-dick; frankenstein; little women; of mice and men; dracula; jane eyre; animal farm; the outsiders/outsiders; lord of the flies; wuthering heights; fahrenheit 451; the giver/giver; a tale of two cities; twilight; charlotte's web; the da vinci code/da vinci code; don quixote; war and peace

## Characters | Name a comic book character
spider-man/spiderman; batman; superman; wonder woman; iron man; the hulk/hulk; captain america; wolverine; the joker/joker; deadpool; thor; black panther; the flash/flash; aquaman; catwoman; harley quinn; venom; robin; green lantern; black widow; storm; daredevil; doctor strange; captain marvel; garfield; snoopy; charlie brown; tintin; asterix

## Art | Name a famous painting
mona lisa; the starry night/starry night; the scream/scream; the last supper/last supper; girl with a pearl earring; the persistence of memory/persistence of memory/melting clocks; the birth of venus/birth of venus; american gothic; guernica; the creation of adam/creation of adam; sunflowers; the kiss; water lilies; the great wave off kanagawa/the great wave/great wave; the night watch/night watch; whistler's mother; nighthawks; las meninas; the son of man/son of man; school of athens; the garden of earthly delights

## Tech | Name a website
google; youtube; facebook; amazon; wikipedia; instagram; netflix; reddit; twitter/x; tiktok; ebay; chatgpt; yahoo; pinterest; linkedin; spotify; twitch; roblox; bing; craigslist; espn; cnn; zillow; etsy; walmart; imdb; discord; paypal

## People | Name a singer
taylor swift; beyonce; adele; ariana grande; michael jackson; elvis presley/elvis; rihanna; billie eilish; justin bieber; lady gaga; ed sheeran; madonna; whitney houston; frank sinatra; bruno mars; harry styles; selena gomez; olivia rodrigo; katy perry; dua lipa; mariah carey; celine dion; the weeknd; sabrina carpenter; miley cyrus; shakira; elton john; dolly parton; britney spears; freddie mercury

## People | Name a comedian or comic actor
kevin hart; adam sandler; jim carrey; robin williams; will ferrell; eddie murphy; dave chappelle; jerry seinfeld; steve martin; chris rock; jim gaffigan; amy schumer; john mulaney; bill burr; ellen degeneres/ellen; jack black; ben stiller; melissa mccarthy; conan o'brien/conan; jimmy fallon; tina fey; steve carell; charlie chaplin; mr. bean/mr bean/rowan atkinson; seth rogen; kristen wiig; sebastian maniscalco; jo koy

## People | Name a famous writer
william shakespeare/shakespeare; j.k. rowling/jk rowling; stephen king; mark twain; charles dickens; jane austen; edgar allan poe/poe; ernest hemingway; dr. seuss/dr seuss; george orwell; j.r.r. tolkien/tolkien/jrr tolkien; f. scott fitzgerald/fitzgerald; roald dahl; harper lee; agatha christie; leo tolstoy/tolstoy; maya angelou; homer; dante; emily dickinson; oscar wilde; john steinbeck; c.s. lewis/cs lewis; virginia woolf; toni morrison; rick riordan; judy blume; robert frost

## People | Name a philosopher
socrates; plato; aristotle; confucius; friedrich nietzsche/nietzsche; immanuel kant/kant; rene descartes/descartes; karl marx/marx; john locke; thomas hobbes/hobbes; jean-paul sartre/sartre; david hume/hume; niccolo machiavelli/machiavelli; jean-jacques rousseau/rousseau; soren kierkegaard/kierkegaard; voltaire; marcus aurelius; seneca; lao tzu/laozi; epicurus; pythagoras; simone de beauvoir; hegel; diogenes; ludwig wittgenstein/wittgenstein; john stuart mill; thomas aquinas; baruch spinoza/spinoza

## People | Name a composer
mozart/wolfgang amadeus mozart; beethoven/ludwig van beethoven; bach/johann sebastian bach; chopin; tchaikovsky; vivaldi; handel; haydn; brahms; schubert; debussy; wagner; verdi; john williams; hans zimmer; stravinsky; rachmaninoff; liszt; puccini; mahler; dvorak; gershwin; schumann; mendelssohn; ravel; strauss; holst; elgar; satie; philip glass

## People | Name a mathematician
pythagoras; isaac newton/newton; albert einstein/einstein; euclid; archimedes; carl friedrich gauss/gauss; leonhard euler/euler; rene descartes/descartes; alan turing/turing; fibonacci; blaise pascal/pascal; gottfried leibniz/leibniz; pierre de fermat/fermat; galileo; ada lovelace; srinivasa ramanujan/ramanujan; john nash; bernhard riemann/riemann; kurt godel/godel; katherine johnson; hypatia; george boole/boole; john von neumann/von neumann; terence tao; emmy noether/noether; benoit mandelbrot/mandelbrot; al-khwarizmi; georg cantor/cantor

## People | Name an inventor
thomas edison/edison; benjamin franklin; nikola tesla/tesla; alexander graham bell/graham bell; the wright brothers/wright brothers; henry ford; steve jobs; leonardo da vinci/da vinci; johannes gutenberg/gutenberg; james watt; elon musk; bill gates; tim berners-lee; guglielmo marconi/marconi; alfred nobel/nobel; george washington carver; eli whitney; samuel morse/morse; louis pasteur/pasteur; archimedes; galileo; james dyson/dyson; hedy lamarr; isaac newton; charles babbage/babbage; john logie baird; karl benz/benz

## People | Name an astronaut
neil armstrong; buzz aldrin; yuri gagarin; sally ride; john glenn; chris hadfield; alan shepard; mae jemison; scott kelly; valentina tereshkova; jim lovell; michael collins; peggy whitson; christa mcauliffe; tim peake; mark kelly; sunita williams/suni williams; gus grissom; eileen collins; gene cernan; jared isaacman; christina koch; bob behnken; doug hurley; frank borman; jessica meir; leonov/alexei leonov

## People | Name a chess player
magnus carlsen; bobby fischer; garry kasparov; hikaru nakamura; judit polgar; anatoly karpov; mikhail tal; jose raul capablanca/capablanca; paul morphy; viswanathan anand/vishy anand; fabiano caruana; levon aronian; vladimir kramnik; boris spassky; alexander alekhine/alekhine; emanuel lasker; ding liren; gukesh/d gukesh; alireza firouzja; wesley so; ian nepomniachtchi/nepo; hou yifan; mikhail botvinnik; tigran petrosian; levy rozman/gothamchess; anna cramling

## People | Name a fashion designer
coco chanel/chanel; giorgio armani/armani; ralph lauren; calvin klein; versace/gianni versace/donatella versace; tom ford; christian dior/dior; michael kors; vera wang; gucci/guccio gucci; karl lagerfeld; louis vuitton; yves saint laurent; tommy hilfiger; marc jacobs; valentino; virgil abloh; alexander mcqueen; kate spade; stella mccartney; donna karan; oscar de la renta; dolce and gabbana; prada/miuccia prada; vivienne westwood; diane von furstenberg; balmain; givenchy

## People | Name a supermodel
tyra banks; kendall jenner; gigi hadid; heidi klum; naomi campbell; kate moss; cindy crawford; bella hadid; gisele bundchen/gisele; adriana lima; claudia schiffer; christie brinkley; twiggy; karlie kloss; cara delevingne; miranda kerr; alessandra ambrosio; linda evangelista; chrissy teigen; ashley graham; hailey bieber; candice swanepoel; iman; elle macpherson; behati prinsloo; kate upton; emily ratajkowski; irina shayk

## Sports | Name an NFL player, past or present
tom brady; patrick mahomes; travis kelce; peyton manning; jerry rice; aaron rodgers; josh allen; lamar jackson; joe montana; walter payton; jim brown; barry sanders; brett favre; emmitt smith; lawrence taylor; randy moss; dan marino; jj watt; deion sanders; saquon barkley; justin jefferson; joe burrow; jalen hurts; rob gronkowski/gronk; odell beckham jr/odell beckham; calvin johnson; ray lewis; tyreek hill; aaron donald; christian mccaffrey

## Sports | Name a cyclist
lance armstrong; tadej pogacar/pogacar; chris froome; eddy merckx; greg lemond; bradley wiggins; mark cavendish; jonas vingegaard/vingegaard; miguel indurain; peter sagan; alberto contador; geraint thomas; marco pantani; bernard hinault; jacques anquetil; fausto coppi; remco evenepoel; wout van aert; mathieu van der poel; cadel evans; chris hoy; laura kenny; jason kenny; marianne vos; primoz roglic/roglic; vincenzo nibali; tom pidcock; julian alaphilippe

## Sports | Name a swimmer
michael phelps; katie ledecky; ryan lochte; mark spitz; missy franklin; ian thorpe; simone manuel; caeleb dressel; summer mcintosh; adam peaty; leon marchand; dara torres; natalie coughlin; janet evans; matt biondi; gary hall jr; aaron peirsol; cate campbell; emma mckeon; ariarne titmus; sun yang; pieter van den hoogenband; johnny weissmuller; diana nyad; michael gross; kristof milak; regan smith; lilly king; gretchen walsh

## Sports | Name a track and field athlete
usain bolt; carl lewis; jesse owens; florence griffith joyner/flo jo/flo-jo; michael johnson; jackie joyner-kersee; allyson felix; sha'carri richardson/shacarri richardson; noah lyles; mondo duplantis/armand duplantis; sydney mclaughlin; eliud kipchoge; mo farah; jessica ennis; shelly-ann fraser-pryce; elaine thompson; roger bannister; sebastian coe; haile gebrselassie; sergey bubka; yelena isinbayeva; edwin moses; bob beamon; wilma rudolph; femke bol; faith kipyegon; jakob ingebrigtsen; julien alfred

## Sports | Name a figure skater
michelle kwan; nathan chen; yuzuru hanyu; tara lipinski; kristi yamaguchi; scott hamilton; dorothy hamill; peggy fleming; brian boitano; nancy kerrigan; tonya harding; sasha cohen; johnny weir; adam rippon; ilia malinin; alysa liu; kim yuna/yuna kim; katarina witt; evgeni plushenko/plushenko; sonja henie; kamila valieva; tessa virtue; scott moir; torvill and dean/jayne torvill; christopher dean; gracie gold; mirai nagasu; alina zagitova; yevgenia medvedeva

## Sports | Name a racing driver
lewis hamilton; max verstappen; michael schumacher; ayrton senna; dale earnhardt; jeff gordon; sebastian vettel; fernando alonso; charles leclerc; lando norris; jimmie johnson; danica patrick; mario andretti; richard petty; niki lauda; alain prost; kimi raikkonen; dale earnhardt jr; carlos sainz; daniel ricciardo; oscar piastri; george russell; jackie stewart; nigel mansell; james hunt; juan manuel fangio; chase elliott; kyle busch; helio castroneves; jenson button

## World | Name a city anywhere in the world
new york/new york city/nyc; paris; london; tokyo; los angeles/la; chicago; rome; dubai; sydney; miami; barcelona; hong kong; beijing; las vegas; berlin; madrid; toronto; moscow; amsterdam; san francisco; seoul; venice; mumbai; rio de janeiro/rio; cairo; bangkok; singapore; istanbul; mexico city; boston

## World | Name a famous museum
the louvre/louvre; the smithsonian/smithsonian; the metropolitan museum of art/the met/met museum; the british museum/british museum; the museum of modern art/moma; the natural history museum/natural history museum/american museum of natural history; the vatican museums/vatican museum; the guggenheim/guggenheim; the uffizi/uffizi gallery; the prado/prado; the national gallery/national gallery; the rijksmuseum/rijksmuseum; the hermitage/hermitage; musee d'orsay/orsay; tate modern; the getty/getty center; the art institute of chicago; national air and space museum/air and space museum; the field museum/field museum; the van gogh museum/van gogh museum; holocaust museum; the acropolis museum; the egyptian museum; the science museum/science museum; the anne frank house/anne frank house; the louvre abu dhabi

## Sports | Name a stadium or arena
madison square garden/msg; wembley stadium/wembley; yankee stadium; the colosseum/colosseum; old trafford; fenway park; camp nou; wrigley field; at&t stadium/att stadium/cowboys stadium; lambeau field; sofi stadium; santiago bernabeu/bernabeu; dodger stadium; anfield; the rose bowl/rose bowl; maracana; staples center/crypto.com arena; allegiant stadium; mercedes-benz stadium; arrowhead stadium; michigan stadium/the big house; metlife stadium; td garden; allianz arena; signal iduna park; caesars superdome/superdome; soldier field; emirates stadium; ohio stadium/the horseshoe

## World | Name a skyscraper or famous tower
the eiffel tower/eiffel tower; burj khalifa; the empire state building/empire state building; the cn tower/cn tower; the leaning tower of pisa/leaning tower of pisa/tower of pisa; one world trade center/freedom tower; the space needle/space needle; big ben/elizabeth tower; willis tower/sears tower; the shard/shard; petronas towers; taipei 101; tokyo tower; tokyo skytree; shanghai tower; chrysler building; the twin towers/world trade center; burj al arab; the tower of london; trump tower; the gherkin; jeddah tower; marina bay sands; lotte world tower; the berlin tv tower/fernsehturm; one57; 432 park avenue

## World | Name a cathedral or famous church
notre dame/notre-dame de paris/notre dame cathedral; st. peter's basilica/st peters basilica; the sistine chapel/sistine chapel; westminster abbey; st. paul's cathedral/st pauls cathedral; sagrada familia/la sagrada familia; st. patrick's cathedral/st patricks cathedral; the hagia sophia/hagia sophia; st. basil's cathedral/st basils cathedral; cologne cathedral; milan cathedral/duomo di milano/the duomo; canterbury cathedral; the washington national cathedral/national cathedral; chartres cathedral; florence cathedral; sainte-chapelle; sacre-coeur/sacre coeur; westminster cathedral; york minster; salisbury cathedral; the church of the holy sepulchre; st. mark's basilica/st marks basilica; seville cathedral; christ the redeemer

## Food | Name a dish from anywhere in the world
pizza; sushi; tacos; hamburger/burger; pad thai; spaghetti/spaghetti bolognese; fried rice; curry; paella; ramen; lasagna; fish and chips; dumplings; burrito; pho; kebab; croissant; tikka masala/chicken tikka masala; enchiladas; bibimbap; moussaka; poutine; falafel; goulash; risotto; macaroni and cheese/mac and cheese; peking duck; biryani; jollof rice; schnitzel

## Food | Name a cocktail
margarita; mojito; martini; pina colada; cosmopolitan; old fashioned; bloody mary; daiquiri; long island iced tea; mai tai; manhattan; moscow mule; whiskey sour; negroni; mimosa; sex on the beach; tequila sunrise; espresso martini; aperol spritz; gin and tonic; white russian; paloma; screwdriver; sangria; caipirinha; cuba libre; mint julep; french 75; sidecar; tom collins

## Cars | Name a car model
mustang/ford mustang; corvette; camry/toyota camry; civic/honda civic; model 3/tesla model 3; f-150/ford f150/f150; jeep wrangler/wrangler; prius; beetle/vw beetle; accord; corolla; model s; model y; cybertruck; charger; challenger; camaro; 911/porsche 911; golf/vw golf; mini cooper; rav4; tahoe; silverado; explorer; altima; lamborghini aventador/aventador; range rover; cr-v/crv; outback; bronco

## Sports | Name a soccer club anywhere in the world
real madrid; barcelona/fc barcelona/barca; manchester united/man united/man utd; liverpool; manchester city/man city; chelsea; arsenal; bayern munich/bayern; juventus; psg/paris saint-germain; ac milan; inter milan/inter; tottenham/spurs; borussia dortmund/dortmund; atletico madrid; ajax; la galaxy; inter miami; benfica; porto; celtic; rangers; boca juniors; flamengo; napoli; roma; newcastle; aston villa; seattle sounders; santos

## History | Name a famous battle
the battle of gettysburg/gettysburg; d-day/normandy/battle of normandy; the battle of waterloo/waterloo; pearl harbor; the battle of hastings/hastings; the battle of the bulge/battle of the bulge; the battle of stalingrad/stalingrad; the alamo/battle of the alamo; the battle of thermopylae/thermopylae; the battle of midway/midway; iwo jima; the battle of britain/battle of britain; the somme; yorktown; bunker hill; little bighorn/custers last stand; agincourt; trafalgar; antietam; verdun; lexington and concord; okinawa; gallipoli; marathon; saratoga; el alamein; dunkirk; fort sumter

## History | Name a war
world war ii/world war 2/ww2/wwii; world war i/world war 1/ww1/wwi; the civil war/civil war/american civil war; the vietnam war/vietnam war/vietnam; the revolutionary war/revolutionary war/american revolution; the korean war/korean war; the cold war/cold war; the war of 1812; the gulf war/gulf war; the iraq war/iraq war; the hundred years' war/hundred years war; the napoleonic wars; the war in afghanistan/afghanistan war; the trojan war; the crusades; the spanish-american war; the mexican-american war; the french revolution; the wars of the roses; the peloponnesian war; the boer war; the six-day war; the falklands war; the seven years' war; the thirty years' war; the punic wars; the opium wars; the russian revolution

## History | Name an empire or ancient civilization
the roman empire/roman empire/rome; ancient egypt/egypt/egyptians; the british empire/british empire; the ottoman empire/ottoman empire; the mongol empire/mongols; the aztecs/aztec empire; the incas/inca empire; the mayans/maya; ancient greece/greece/greeks; the persian empire/persia; the byzantine empire; the holy roman empire; the spanish empire; the han dynasty; the mughal empire; the babylonians/babylon; the vikings; the soviet union/ussr; the qing dynasty; the ming dynasty; the mesopotamians/mesopotamia; the sumerians/sumer; the carthaginians/carthage; the french empire; the japanese empire; the russian empire; the austro-hungarian empire/austria-hungary; the assyrians

## Animals | Name a fish
salmon; tuna; goldfish; shark; clownfish; trout; cod; catfish; bass; swordfish; tilapia; piranha; carp; betta/betta fish; halibut; mackerel; sardine; anchovy; marlin; pufferfish/puffer fish; angelfish; guppy; eel; stingray; barracuda; snapper; mahi mahi; koi; flounder; grouper

## Animals | Name a mammal
dog; cat; human; lion; elephant; whale; horse; cow; tiger; bear; monkey; dolphin; giraffe; bat; wolf; mouse; rabbit; pig; zebra; kangaroo; gorilla; deer; fox; squirrel; cheetah; panda; koala; hippo/hippopotamus; rhino/rhinoceros; sheep
`;
