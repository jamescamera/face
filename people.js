'use strict';

// Knowledge for the guessing game. One line per character: name | traits.
// A trait on its own is true, ~trait is sometimes or arguably true, and anything
// left out is false. Traits starting with @ expand to the groups below.
const QUESTIONS={
 real:'Is your character a real person?',
 woman:'Is your character female?',
 human:'Does your character look human?',
 animal:'Is your character an animal?',
 alive:'Is this person alive today?',
 old:'Would you call your character old?',
 kid:'Is your character a child or a teenager?',
 singer:'Is your character known for singing?',
 music:'Is your character famous because of music?',
 rapper:'Does your character rap?',
 band:'Was your character in a famous band?',
 instrument:'Is your character known for playing an instrument?',
 classical:'Did your character compose classical music?',
 actor:'Is your character known as an actor?',
 comedy:'Is your character known for making people laugh?',
 action:'Is your character known for action films?',
 sport:'Is your character famous because of sport?',
 football:'Does your character play football, the kind called soccer in the US?',
 team:'Does your character play a team sport?',
 basketball:'Is your character linked to basketball?',
 tennis:'Did your character play tennis?',
 fighter:'Is your character known for boxing or martial arts?',
 politics:'Has your character been involved in politics?',
 president:'Has your character been a president?',
 american:'Is your character American?',
 british:'Is your character British?',
 european:'Is your character from Europe, but not Britain?',
 history:'Did your character live more than a hundred years ago?',
 activist:'Is your character known for fighting for people’s rights?',
 killed:'Was your character killed, or did they die young?',
 science:'Is your character a scientist or an inventor?',
 space:'Does your character have something to do with space?',
 painter:'Is your character a painter or a visual artist?',
 writer:'Did your character write famous books or plays?',
 business:'Did your character start a famous company?',
 rich:'Is your character known for being very rich?',
 tv:'Is your character mainly known from television?',
 online:'Is your character linked to the internet or social media?',
 cook:'Is your character known for cooking?',
 royal:'Is your character a king, queen, prince or princess?',
 leader:'Does your character lead a country, an army or a people?',
 moustache:'Does your character have a moustache? I respect that.',
 beard:'Does your character have a beard?',
 bald:'Is your character bald?',
 blonde:'Does your character have blonde hair?',
 redhead:'Does your character have red or orange hair?',
 longhair:'Is your character known for long hair?',
 glasses:'Does your character wear glasses?',
 hat:'Does your character usually wear a hat, a crown or a helmet?',
 mask:'Does your character wear a mask?',
 cape:'Does your character wear a cape or a cloak?',
 cartoon:'Is your character from a cartoon or an animated film?',
 film:'Is your character best known from films?',
 book:'Did your character first appear in a book?',
 comic:'Did your character first appear in a comic?',
 game:'Is your character from a video game?',
 anime:'Is your character from Japan?',
 disney:'Is your character linked to Disney or Pixar?',
 marvel:'Is your character from Marvel?',
 dc:'Is your character from the Batman and Superman universe?',
 starwars:'Is your character from Star Wars?',
 potter:'Is your character from Harry Potter?',
 legend:'Is your character from a myth, a legend or an old tale?',
 hero:'Is your character a superhero?',
 villain:'Is your character a villain?',
 magic:'Does your character have magic or special powers?',
 flies:'Can your character fly?',
 strong:'Is your character incredibly strong?',
 weapon:'Does your character often use a weapon?',
 sword:'Does your character use a sword?',
 robot:'Is your character a robot or a machine?',
 alien:'Is your character from another planet?',
 monster:'Is your character a kind of monster?',
 undead:'Is your character a ghost, a vampire or some kind of undead?',
 green:'Is your character green?',
 yellow:'Is your character yellow?',
 blue:'Is your character blue?',
 redcolour:'Is red the first colour you think of with your character?',
 pink:'Is pink the first colour you think of with your character?',
 dog:'Is your character a dog?',
 cat:'Is your character some kind of cat?',
 bear:'Is your character a bear?',
 mouse:'Is your character a mouse?',
 bird:'Is your character a bird?',
 sea:'Does your character live in or on the sea?',
 toy:'Is your character a toy or a puppet?',
 detective:'Does your character solve mysteries?',
 school:'Does your character go to school?',
 eats:'Is your character always eating, or thinking about food?',
 lazy:'Is your character a bit lazy or clumsy?',
 mute:'Does your character hardly ever speak properly?',
 parent:'Is your character known for being a parent?',
 sidekick:'Is your character usually someone else’s sidekick or best friend?',
 pirate:'Is your character a pirate?',
 cold:'Does your character make you think of snow or ice?',
 christmas:'Does your character make you think of Christmas?',
 crime:'Is your character involved in crime?',
 vehicle:'Is your character closely linked to cars or driving?'
};
const GROUPS={
 pop:'real human alive singer music',
 star:'real human alive actor film',
 athlete:'real human alive sport',
 toon:'cartoon tv',
 pet:'animal cartoon',
 pixar:'cartoon film disney',
 princess:'woman human cartoon film disney royal legend longhair',
 marvelhero:'human marvel hero comic film action strong',
 dchero:'human dc hero comic film cape',
 wizard:'human potter book film british magic cape',
 wars:'film starwars space',
 mario:'game anime',
 manga:'cartoon anime comic tv human',
 past:'real human history',
 muppet:'toy tv comedy'
};
const PEOPLE=`
Taylor Swift|@pop woman american blonde longhair instrument rich
Beyoncé|@pop woman american band longhair ~blonde rich ~actor
Rihanna|@pop woman business rich longhair
Lady Gaga|@pop woman american blonde actor instrument
Adele|@pop woman british ~blonde ~redhead
Ariana Grande|@pop woman american longhair actor ~tv
Billie Eilish|@pop woman american ~green
Madonna|@pop woman american blonde old ~actor
Shakira|@pop woman blonde longhair
Dua Lipa|@pop woman british longhair
Dolly Parton|@pop woman american blonde old instrument ~actor comedy
Ed Sheeran|@pop british redhead instrument beard ~glasses
Harry Styles|@pop british band ~actor
Justin Bieber|@pop ~blonde online
Drake|@pop rapper beard ~actor ~basketball
Eminem|@pop american rapper blonde ~beard ~actor
Kanye West|@pop american rapper ~beard business rich
Snoop Dogg|@pop american rapper ~beard moustache longhair ~old ~dog
Bad Bunny|@pop rapper ~beard ~moustache ~american
Bruno Mars|@pop american instrument hat ~moustache
Michael Jackson|real human singer music american band killed longhair hat
Elvis Presley|real human singer music american killed actor instrument
Freddie Mercury|real human singer music british band killed moustache instrument
David Bowie|real human singer music british redhead ~actor ~space ~old
Elton John|@pop british glasses instrument old
Paul McCartney|@pop british band instrument old
John Lennon|real human singer music british band instrument killed glasses longhair activist
Bob Marley|real human singer music killed longhair instrument beard band
Bob Dylan|@pop american instrument old ~writer ~hat
Prince|real human singer music american instrument ~moustache ~killed
Whitney Houston|real human singer music american woman ~killed actor
Amy Winehouse|real human singer music british woman killed longhair
Kurt Cobain|real human singer music american band killed blonde longhair instrument
Ozzy Osbourne|real human singer music british band old longhair glasses tv
Mozart|@past music classical instrument european killed ~longhair ~kid
Beethoven|@past music classical instrument european
Tom Cruise|@star american action ~old
Leonardo DiCaprio|@star american ~activist ~blonde rich sea
Brad Pitt|@star american blonde ~old beard longhair
Johnny Depp|@star american pirate moustache beard longhair ~hat ~instrument
Will Smith|@star american rapper singer comedy action tv ~moustache
Dwayne “The Rock” Johnson|@star american action bald sport fighter strong rich
Arnold Schwarzenegger|@star american european action strong politics old sport leader ~robot
Keanu Reeves|@star action beard longhair
Morgan Freeman|@star american old beard
Tom Hanks|@star american old ~comedy ~toy
Ryan Reynolds|@star comedy action business ~hero
Jackie Chan|@star action fighter comedy old
Bruce Lee|real human actor film action fighter killed american
Jim Carrey|@star comedy ~old
Robin Williams|real human actor film american comedy ~old
Charlie Chaplin|real human actor film british comedy moustache hat mute ~history
Zendaya|@star american woman ~singer ~tv longhair
Margot Robbie|@star woman blonde longhair ~pink
Scarlett Johansson|@star american woman action blonde ~marvel ~hero ~singer
Angelina Jolie|@star american woman action longhair activist
Emma Watson|@star british woman activist ~potter ~magic
Jennifer Lawrence|@star american woman action ~blonde comedy ~weapon
Meryl Streep|@star american woman old blonde
Julia Roberts|@star american woman longhair ~redhead ~old
Marilyn Monroe|real human actor film american woman blonde killed ~singer
Audrey Hepburn|real human actor film woman european british activist
Lionel Messi|@athlete football beard rich team
Cristiano Ronaldo|@athlete football european rich ~online team
David Beckham|@athlete football british blonde rich ~beard business team
Kylian Mbappé|@athlete football european team bald
Pelé|real human sport football old team
Diego Maradona|real human sport football longhair ~beard team
Michael Jordan|@athlete basketball american bald business rich ~old team
LeBron James|@athlete basketball american beard rich team
Kobe Bryant|real human sport basketball american killed team
Shaquille O’Neal|@athlete basketball american bald strong comedy tv team
Serena Williams|@athlete tennis american woman strong business
Roger Federer|@athlete tennis european rich
Rafael Nadal|@athlete tennis european longhair strong
Usain Bolt|@athlete
Muhammad Ali|real human sport fighter american activist strong old
Mike Tyson|@athlete fighter american bald strong
Tiger Woods|@athlete american hat rich
Lewis Hamilton|@athlete british vehicle beard longhair hat
Simone Biles|@athlete american woman strong
Michael Phelps|@athlete american sea
Tom Brady|@athlete american hat rich team
Barack Obama|real human alive politics president leader american writer
Donald Trump|real human alive politics president leader american blonde old rich business tv online
Joe Biden|real human alive politics president leader american old
Abraham Lincoln|@past politics president leader american beard hat killed activist
George Washington|@past politics president leader american old
John F. Kennedy|real human politics president leader american killed
Winston Churchill|real human politics leader british old bald hat writer
Queen Elizabeth II|real human woman british royal old hat leader rich
King Charles III|real human alive british royal old leader rich hat
Princess Diana|real human woman british royal blonde killed activist
Napoleon|@past european leader hat politics royal weapon
Julius Caesar|@past european leader politics killed hat sword
Cleopatra|@past woman royal leader killed politics hat
Mahatma Gandhi|real human politics leader activist bald moustache glasses old killed
Nelson Mandela|real human politics leader president activist old
Martin Luther King Jr.|real human politics activist american killed moustache leader
Rosa Parks|real human woman american activist old glasses politics
Joan of Arc|@past woman european leader sword killed kid legend
Henry VIII|@past british royal leader hat beard redhead
Queen Victoria|@past woman british royal leader old hat
Genghis Khan|@past leader beard moustache sword weapon hat royal
Christopher Columbus|@past european sea hat
Amelia Earhart|real human woman american flies killed hat
Neil Armstrong|real human american space hat flies old
Anne Frank|real human woman european kid writer killed book
Albert Einstein|real human science moustache old european american longhair
Isaac Newton|@past science british longhair
Marie Curie|real human woman science european ~history
Stephen Hawking|real human science british glasses space writer
Charles Darwin|@past science british beard old bald writer
Nikola Tesla|real human science moustache european american ~history
Leonardo da Vinci|@past science painter european beard old longhair hat
Galileo|@past science european beard old space
Thomas Edison|@past science american old business
William Shakespeare|@past writer british beard moustache bald
Vincent van Gogh|@past painter european redhead beard hat killed
Pablo Picasso|real human painter european old bald
Frida Kahlo|real human woman painter ~moustache killed
Salvador Dalí|real human painter european moustache old
Andy Warhol|real human painter american blonde glasses
J.K. Rowling|real human alive woman writer british rich redhead ~potter
Stephen King|real human alive writer american glasses old ~monster
Agatha Christie|real human woman writer british old ~detective
Walt Disney|real human american moustache business cartoon disney film
Elon Musk|real human alive american business rich space vehicle online science
Steve Jobs|real human american business rich glasses beard bald
Bill Gates|real human alive american business rich glasses old activist
Mark Zuckerberg|real human alive american business rich online
Jeff Bezos|real human alive american business rich bald space online
Oprah Winfrey|real human alive woman american tv rich business actor old
Gordon Ramsay|real human alive british tv cook blonde business
Kim Kardashian|real human alive woman american tv online rich business longhair
MrBeast|real human alive american online rich beard moustache business comedy
David Attenborough|real human alive british tv old ~animal
Harry Potter|@wizard kid glasses school
Hermione Granger|@wizard kid woman school longhair sidekick
Ron Weasley|@wizard kid school redhead sidekick eats
Albus Dumbledore|@wizard old beard moustache longhair glasses hat leader
Lord Voldemort|@wizard villain bald monster leader ~human
Severus Snape|@wizard longhair ~villain
Hagrid|@wizard beard longhair strong moustache
Gandalf|human book film magic old beard moustache longhair hat cape sword leader
Frodo Baggins|human book film cape sword ~magic
Gollum|book film bald monster villain ~undead sea ~human
Luke Skywalker|@wars human blonde sword magic
Darth Vader|@wars human villain mask cape sword magic parent robot leader hat
Yoda|@wars green alien old magic sword bald cape
Princess Leia|@wars human woman royal longhair leader weapon
Han Solo|@wars human weapon vehicle crime
Chewbacca|@wars alien strong mute sidekick longhair weapon
R2-D2|@wars robot mute blue sidekick
C-3PO|@wars robot yellow sidekick
Superman|@dchero alien flies strong redcolour blue
Batman|@dchero mask rich detective vehicle
The Joker|human dc comic film villain green crime comedy
Wonder Woman|@dchero woman sword strong royal longhair flies legend ~cape
Harley Quinn|human dc comic film villain woman blonde weapon crime comedy longhair
Catwoman|human dc comic film woman mask crime ~villain ~cat
Robin|@dchero mask sidekick kid
Spider-Man|@marvelhero mask kid redcolour school ~blue
Iron Man|@marvelhero rich robot flies beard moustache mask redcolour science
Captain America|@marvelhero blonde blue american mask weapon leader
Thor|@marvelhero blonde longhair cape beard flies weapon legend royal alien magic
Hulk|marvel hero comic film action strong green monster science ~human
Black Widow|@marvelhero woman redhead weapon
Wolverine|@marvelhero beard weapon
Deadpool|@marvelhero mask redcolour comedy sword weapon
Thanos|marvel comic film villain alien strong bald leader
Groot|marvel comic film alien strong mute hero sidekick
Black Panther|@marvelhero mask royal cat leader rich
James Bond|human book film action british weapon vehicle
Indiana Jones|human film action american hat weapon
Jack Sparrow|human film pirate disney hat beard moustache longhair sword sea comedy
Forrest Gump|human film american book ~sport hat
Rocky Balboa|human film american sport fighter strong
The Terminator|human film robot action weapon strong glasses ~villain
E.T.|film alien space flies bald ~mute
King Kong|film monster animal strong mute
Godzilla|film monster strong mute anime sea ~green ~animal
Shrek|cartoon film green monster bald strong comedy
Donkey from Shrek|@pet film sidekick comedy
Puss in Boots|@pet film cat sword hat legend
Sherlock Holmes|human book british detective hat history
Dracula|human book film undead villain cape monster european flies royal
Frankenstein’s Monster|book film undead monster strong green ~human mute
Mr. Bean|human tv film british comedy mute lazy vehicle
Walter White|human tv american crime bald beard moustache glasses hat science villain parent
Homer Simpson|@toon human yellow bald american comedy parent lazy eats
Bart Simpson|@toon human yellow kid american comedy school
Marge Simpson|@toon human yellow woman american comedy parent blue longhair
Lisa Simpson|@toon human yellow kid woman american school instrument
SpongeBob SquarePants|@toon yellow sea comedy cook
Patrick Star|@toon pink sea comedy sidekick lazy animal
Scooby-Doo|@pet tv dog detective eats comedy
Shaggy|@toon human detective eats beard comedy sidekick
Mickey Mouse|@pet disney mouse comedy
Minnie Mouse|@pet disney mouse woman pink
Donald Duck|@pet disney bird hat blue comedy
Goofy|@pet disney dog hat lazy comedy parent
Pluto|@pet disney dog mute yellow
Bugs Bunny|@pet tv comedy eats
Tweety|@pet tv bird yellow flies
Tom from Tom and Jerry|@pet tv cat mute comedy
Jerry from Tom and Jerry|@pet tv mouse mute comedy
Garfield|@pet tv comic cat eats lazy redhead comedy
Snoopy|@pet tv comic dog mute
Winnie the Pooh|@pet disney book bear eats yellow lazy toy
Paddington|animal book film bear hat eats british blue
Peppa Pig|@pet tv woman kid pink british
Bluey|@pet tv dog woman kid blue
Elsa|@princess magic blonde blue ~legend cold
Anna from Frozen|@princess redhead cape ~legend cold
Olaf|@pixar comedy sidekick ~toy cold
Simba|@pet film disney cat royal leader redhead
Ariel|@princess sea redhead
Cinderella|@princess blonde blue
Snow White|@princess ~longhair killed
Belle|@princess book yellow
Rapunzel|@princess blonde magic pink
Mulan|woman human cartoon film disney sword legend longhair fighter
Moana|woman human cartoon film disney sea longhair leader kid
Aladdin|human cartoon film disney legend crime hat
Genie|@pixar magic blue flies comedy legend beard
Peter Pan|human cartoon film disney book flies kid hat green sword magic
Captain Hook|human cartoon film disney book pirate villain moustache hat sword sea longhair
Tinker Bell|cartoon film disney book flies magic woman blonde green ~human
Alice in Wonderland|human cartoon film disney book woman kid blonde blue longhair
Pinocchio|@pixar book toy kid legend
Buzz Lightyear|@pixar toy space green
Woody|@pixar toy hat leader
Nemo|@pet film disney sea kid redhead
Dory|@pet film disney sea woman blue sidekick
WALL-E|@pixar robot space mute
Lightning McQueen|@pixar vehicle redcolour robot sport
Barbie|human woman toy blonde longhair pink film
Super Mario|@mario human moustache hat redcolour
Luigi|@mario human moustache hat green sidekick
Princess Peach|@mario human woman royal blonde pink longhair hat
Bowser|@mario villain monster royal strong redhead
Yoshi|@mario green animal eats
Donkey Kong|@mario animal strong eats
Kirby|@mario pink eats flies
Sonic the Hedgehog|@mario animal blue
Pikachu|@mario animal cartoon tv yellow magic mute sidekick
Ash Ketchum|@manga game kid hat
Link from Zelda|@mario human sword blonde green hat mute
Princess Zelda|@mario human woman royal magic blonde longhair
Pac-Man|@mario yellow eats mute
Lara Croft|game human woman film action weapon british rich longhair
Steve from Minecraft|game human beard mute weapon
Goku|@manga strong fighter flies alien magic eats
Naruto|@manga blonde kid fighter magic
Monkey D. Luffy|@manga pirate hat strong sea eats
Sailor Moon|@manga woman kid magic blonde longhair hero school
Totoro|cartoon film anime animal monster mute magic flies
Hello Kitty|cartoon anime cat woman pink mute animal
Santa Claus|human legend christmas old beard moustache hat redcolour magic flies glasses cold
The Grinch|cartoon film book christmas green villain cold
Easter Bunny|legend animal eats
Robin Hood|human legend british weapon hat crime green
King Arthur|human legend british royal sword leader hat
Merlin|human legend british magic old beard longhair hat
Zeus|human legend old beard leader magic strong longhair european
Hercules|human legend strong hero european ~disney ~cartoon
Medusa|human legend woman monster villain european
Willy Wonka|human book film hat eats rich ~magic
Katniss Everdeen|human book film woman kid weapon longhair american
Eleven from Stranger Things|human tv woman kid magic american school
Wednesday Addams|human tv woman kid school american longhair
Jon Snow|human tv book sword cape beard longhair leader cold
Daenerys Targaryen|human tv book woman royal blonde longhair leader
Mary Poppins|human book film disney woman magic flies hat british
Peter Griffin|@toon human american comedy parent lazy glasses
Stewie Griffin|@toon human american comedy kid villain
Rick Sanchez|@toon human science old comedy space blue
Morty|@toon human kid comedy space sidekick school yellow
Eric Cartman|@toon human american kid comedy hat eats school
Optimus Prime|robot alien toy vehicle leader cartoon film strong weapon
The Doctor from Doctor Who|human tv alien british space science
A Minion|cartoon film yellow glasses sidekick comedy mute
Gru|human cartoon film bald villain parent comedy crime
Kermit the Frog|@muppet animal green instrument
Miss Piggy|@muppet animal woman blonde pink
Elmo|@muppet redcolour monster kid
Cookie Monster|@muppet monster blue eats
Big Bird|@muppet animal bird yellow
Barney the Dinosaur|tv animal kid ~toy singer pink
Dora the Explorer|@toon human kid woman pink
Inspector Gadget|@toon human detective robot hat ~lazy
Popeye|@toon human comic sea strong eats hat bald
Tintin|human comic book cartoon european detective redhead blonde
Asterix|human comic cartoon european strong moustache hat sword blonde history
Paul the Octopus|animal real sea football
Laika|animal real dog space killed
`;
if(typeof module!=='undefined')module.exports={QUESTIONS,GROUPS,PEOPLE};
