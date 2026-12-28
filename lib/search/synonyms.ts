// Words that should find each other: Polish and English names of common ingredients, and
// Polish forms the stemmer in text.ts cannot connect (jajko/jaj, marchew/marchewka).
// Single words only. One group per line; endings are handled by the stemmer.
// "pasta" is left out on purpose: in Polish it means paste (pasta miso, pasta curry).
const GROUPS = `
kurczak chicken
indyk turkey
wołowina wołowy beef
wieprzowina wieprzowy pork
boczek bacon
szynka ham
kiełbasa sausage
ryba ryby fish
łosoś salmon
tuńczyk tuna
dorsz cod
krewetka shrimp prawn
jajko jajo jaj egg
mleko milk
masło butter
ser cheese
śmietana śmietanka cream
jogurt yogurt yoghurt
twaróg twarożek
maślanka buttermilk
mąka mąki mąkę flour
cukier sugar
sól soli salt
pieprz pepper
woda wody water
olej oil
oliwa oil
oliwka olive
ocet vinegar
miód honey
drożdże yeast
chleb bread
makaron noodle spaghetti
ryż rice
kasza groats
owsiany owies oat
kukurydza corn
soczewica lentil
ciecierzyca cieciorka chickpea
fasola fasolka bean
groszek pea
sojowy soja soy
cebula onion
szalotka shallot
czosnek garlic
imbir ginger
marchew marchewka carrot
ziemniak kartofel potato
pomidor pomidorki tomato
ogórek cucumber
papryka paprika
cukinia zucchini courgette
bakłażan eggplant aubergine
dynia pumpkin squash
brokuł broccoli
kalafior cauliflower
kapusta cabbage
szpinak spinach
jarmuż kale
sałata lettuce
pieczarka grzyb mushroom
szparagi asparagus
seler celery
burak beet beetroot
awokado avocado
szczypiorek chive
kolendra cilantro coriander
pietruszka parsley
bazylia basil
mięta mint
tymianek thyme
rozmaryn rosemary
koperek koper dill
cynamon cinnamon
kumin kmin cumin
kurkuma turmeric
wanilia waniliowy vanilla
goździk clove
cytryna cytrynowy lemon
limonka lime
pomarańcza pomarańczowy orange
jabłko jabłkowy apple
gruszka pear
banan bananowy banana
truskawka truskawkowy strawberry
malina raspberry
borówka jagoda blueberry
żurawina cranberry
śliwka plum
wiśnia cherry
kokos kokosowy coconut
czekolada czekoladowy chocolate
kakao cocoa
orzech orzechowy nut
arachidowy peanut
migdał migdałowy almond
nerkowiec nerkowców cashew
sezam sezamowy sesame
słonecznik sunflower
zupa zupy soup
sałatka salad
ciasto cake
ciastko cookie
naleśnik pancake
klopsik meatball
sos sauce
`;

export const SYNONYM_GROUPS: string[][] = GROUPS.trim()
  .split("\n")
  .map((line) => line.split(" "));
