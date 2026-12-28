// Living beings in the words of a model, as few kinds as possible. A man on a bicycle and "a figure in a grey suit" are both a person.
const KINDS = {
  person: /\b(m[ae]n|wom[ae]n|child(ren)?|boys?|girls?|persons?|people|humans?|kids?|bab(y|ies)|lad(y|ies)|guys?|toddlers?|teen\w*|adults?|grand(ma|pa|mother|father|son|daughter)|granny|mother|father|mom|dad|sisters?|brothers?|uncle|aunt|cousins?|niece|nephew|daughter|driver|farmer|chef|officer|policem[ae]n|worker|king|queen|wizard|witch|knight|pirate|astronaut|clown)\b/i,
  cat: /\b(cats?|kittens?|tomcat|feline)\b/i, dog: /\b(dogs?|pupp(y|ies)|hound)\b/i,
  bird: /\b(birds?|pigeons?|doves?|gulls?|seagulls?|crows?|owls?|parrots?|sparrows?|ducks?|geese|goose|chickens?|hens?|roosters?|penguins?|eagles?|swans?|ravens?|hawks?|turkeys?|peacocks?|flamingoe?s?|ostrich(es)?|toucans?|robins?|puffins?|pelicans?|storks?)\b/i,
  rabbit: /\b(rabbits?|bunn(y|ies)|hares?)\b/i, mouse: /\b(mouse|mice|rats?|hamsters?|squirrels?|chipmunks?|guinea pigs?|gerbils?)\b/i, bear: /\b(bears?|pandas?)\b/i,
  fox: /\b(fox(es)?|wol(f|ves))\b/i, horse: /\b(horses?|pon(y|ies)|donkeys?)\b/i, farm: /\b(cows?|bulls?|cal(f|ves)|pigs?|sheep|goats?|lambs?)\b/i,
  frog: /\b(frogs?|toads?|lizards?|turtles?|tortoises?|snakes?|crocodiles?|dinosaurs?|dragons?)\b/i, fish: /\b(fish(es)?|sharks?|octopus|whales?|dolphins?|crabs?)\b/i,
  snail: /\b(snails?|slugs?|worms?|caterpillars?|bees?|ants?|spiders?|beetles?|butterfl(y|ies)|insects?)\b/i,
  wild: /\b(lions?|tigers?|elephants?|monkeys?|apes?|giraffes?|zebras?|deer|kangaroos?|hedgehogs?|raccoons?|otters?|seals?|beavers?|badgers?|moles?|weasels?|ferrets?|skunks?|sloths?|llamas?|alpacas?|camels?|walrus(es)?|koalas?|gorillas?|chimp(anzee)?s?|hippo(potamus|s)?|rhino(ceros|s)?|reindeer|moose|leopards?|cheetahs?|panthers?|porcupines?|meerkats?)\b/i,
  robot: /\b(robots?|androids?)\b/i,
};
// [{ kind, word }], in the order in which a text names them. In "a guard dog" and "a cat lady" only the second word says what it is.
export const kindsIn = (text) => Object.entries(KINDS).map(([kind, words]) => ({ kind, at: words.exec(text) })).filter(({ at }) => at).sort((a, b) => a.at.index - b.at.index)
  .filter(({ at }, i, all) => !all[i + 1] || text.slice(at.index + at[0].length, all[i + 1].at.index).trim()).map(({ kind, at }) => ({ kind, word: at[0] }));
// Where somebody is described, a job says it too: "a round baker". In the words of a picture it can be a place, such as an empty barber shop.
const JOBS = /\b(baker|butcher|barber|cook|teacher|doctor|nurse|clerk|waiter|waitress|(light|shop|zoo)?keeper|guard|soldier|sailor|captain|pilot|(post|mail|fisher|fire|snow)m[ae]n|scientist|inventor|detective|student|neighbou?r|princess|prince|cowboy|twins?)\b/i;
export const kindOf = (text) => kindsIn(text)[0]?.kind ?? (JOBS.test(text) ? 'person' : null);
