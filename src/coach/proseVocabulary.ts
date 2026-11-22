/**
 * The allow-list for the model's general advice (leg c3cd; `proseGuard.ts`
 * `wordsOffList`): any word of a prose answer that is not here refuses the
 * answer. Written by hand (the leg and sonnet helpers, by field), never
 * downloaded. Inflections are explicit: "fours" is not here because "four"
 * is not, and nothing is derived from a stem. `proseVocabulary.test.ts`
 * holds that no number, ordinal, multiple, fraction, tuplet, note-name,
 * tuning, app, medical, praise, first- or second-person word is on it.
 *
 * To add a word: put it in its field, in order, with every form it needs,
 * and run the test. Never add a word only to raise the share shown.
 */

/** function and general words: 2097 words. */
const FIELD_FUNCTION_AND_GENERAL_WORDS = `
a abandon abandoned abandoning abandons about above accident accidentally accordingly accuracy accurate
accurately across actually adapt adapted adapting adapts add added adding adds adjust adjusted adjusting
adjustment adjusts advanced advantage advantages advice advise advised advises advising after afterward
afterwards again against ahead aim aimed aiming aims align aligned aligning alignment aligns all allow allowed
allowing allows almost alone along alongside already also alternate alternated alternates alternating although
altogether always among amount amounts an anchor anchored anchoring anchors and angle angles another
anticipate anticipated anticipates anticipating anticipation any anybody anyhow anymore anyone anything anyway
anywhere apart apparently appear appeared appearing appears applied applies apply applying approach approached
approaches approaching appropriate appropriately approximately are aren't arm arms around as aside assume
assumed assumes assuming assumption at attention automatic automatically avoid avoided avoiding avoids aware
awareness away awkward awkwardly back backward backwards bad badly balance balanced balances balancing bang
banged banging bangs barely base based basic basically basics basing basis be beat beating beats became
because become becomes becoming been before beforehand began begin beginning begins begun behind being believe
believed believes believing belong belonged belonging belongs below bend bending bends beneath beneficial
benefit benefited benefiting benefits bent beside besides best better between beyond big bigger biggest bit
bits block blocks bodies body bored boredom boring both bottom bounce bounced bounces bouncing brain break
breaking breaks breath breathe breathed breathes breathing breaths bridge bridged bridges bridging brief
briefly bring bringing brings broke broken brought brush brushed brushes brushing build building builds busy
but buzz buzzed buzzes buzzing by call called calling calls calm calmer calmly came can can't cannot careful
carefully carried carries carry carrying case cases catch catches catching caught cause caused causes causing
cease ceased ceases ceasing center centre certain chair challenge challenges challenging change changed
changes changing check checked checking checks choice choices choose chooses choosing chose chosen chunk
chunks clean cleaner cleanest cleanly clear clearer clearest clearly close closed closely closer closes
closest closing clue clues cluttered combination combine combined combines combining come comes comfort
comfortable comfortably coming common compare compared compares comparing comparison completely complex
complicated concentrate concentrated concentrates concentrating concentration confidence confident connect
connected connecting connection connects consequently consider considered considering considers consistency
consistent consistently constant constantly contain contained containing contains continually continue
continued continues continuing continuously control controlled controlling controls correct corrected
correcting correction corrections correctly corrects could couldn't cover covered covering covers create
created creates creating crisp cross crossed crosses crossing curl curled curling curls current currently
curve curved cut cuts cutting daily day days deal dealing deals dealt decide decided decides deciding decision
decisions deep deeper deepest definitely delay delayed delaying delays deliberate deliberately depend depended
depending depends despite develop developed developing develops different differently difficult difficulties
difficulty direction directions disadvantage discover discovered discovering discovers distance distances
distract distracted distracting distraction distractions distracts do does doesn't doing don't done doubt
doubted doubtful doubts down downward draw drawing drawn draws drew during each ear earlier early ears ease
eased eases easier easiest easily easing easy edge edges effort effortless effortlessly efforts either elbow
elbows else emotion emotions emptied empties empty emptying end ended ending ends energy enjoy enjoyable
enjoyed enjoying enjoyment enjoys enough entirely error errors especially even evening evenings evenly
eventually every everybody everyone everything everywhere evidence exactly example examples except exercise
exercised exercises exercising exist existed existing exists expect expected expecting expects experiment
experimenting experiments explore explored explores exploring expose exposed exposes exposing extend extended
extending extends extension extra extremely eye eyes fade faded fades fading fairly fall fallen falling falls
far farther fast faster fastest feel feeling feelings feels feet fell felt few fewer fewest fill filled
filling fills final finally find finding finds fine finger fingers fingertip fingertips finish finished
finishes finishing firm firmer firmly fit fits fitted fitting fix fixed fixes fixing flexibility flexible
float floated floating floats flow flowed flowing flows focus focused focuses focusing follow followed
following follows foot for force forced forcing forearm forearms forget forgets forgetting forgot forgotten
form formed forming forms forward forwards found foundation foundations free freedom freely freer from front
full fuller fully fun fundamental fundamentals further furthermore furthest future gain gained gaining gains
gap gaps gave general generally gentle gentler gently get gets getting give given gives giving glide glided
glides gliding go goal goals goes going gone good got gotten gradual gradually grew grip gripped gripping
grips group grouped grouping groups grow growing grown grows growth guess guessed guesses guessing guidance
guide guided guides guiding habit habits habitual hand handle handled handles handling hands happen happened
happening happens hard harder hardest hardly has hasn't have haven't having he he'll he's head hear hearing
hears heavier heaviest heavy held help helped helpful helping helps hence her here here's hers herself hid
hidden hide hides hiding him himself hint hinted hinting hints his hit hits hitting hold holding holds hope
hoped hopes hoping hour hours how how's however hug huge hugged hugging hugs hum humming hums hurried hurries
hurry hurrying idea ideas if imagination imagine imagined imagines imagining immediately implied implies imply
implying important impossible improper improve improvement improves improving in include included includes
including increase increased increases increasing indeed indicate indicated indicates indicating individually
inner inside instance instead instinct instinctive instinctively intention intentional intentionally interest
interested interesting interests into involve involved involves involving inward irregular is isn't issue
issues it it'll it's its itself join joined joining joins jump jumped jumping jumps just keep keeping keeps
kept kind kinds knew knock knocked knocking knocks know knowing known knows lag lagging lags large largely
larger largest last lasting lasts late lately later latest lead leading leads lean leaned leaning leans leap
leaping leaps leapt learn learned learning learns learnt least leave leaves leaving led left leg legs length
lengths less let lets letting lift lifted lifting lifts light lighten lightened lightening lightens lighter
lightest lightly like liked likely likes likewise liking line lines linger lingered lingering lingers link
linked linking links list listen listened listening listens listing lists little lock locked locking locks
long longer longest look looking looks loose loosely loosen loosened loosening loosens looser loosest lose
loses losing loss lost lot lots loud louder loudest loudly lower lowered lowering lowers made mainly maintain
maintained maintaining maintains make makes making manage managed manages managing many match matched matches
matching matter mattered mattering matters may maybe mean meaning means meant meanwhile mental mentally merely
mess messy method methods middle might mind mindful minds minute minutes mismatch mistake mistakes moment
moments month monthly months mood moods more moreover morning mornings most mostly motion motions motivated
motivation move moved movement movements moves moving much muscle muscles music musical must mustn't name
named names naming narrow narrower natural naturally near nearby nearly neck need needed needing needn't needs
neither never nevertheless new newer newest next night nights no nobody nod nodded nodding nods nonetheless
nor normal normally not note noted notes nothing notice notices noticing noting now nowhere objective
objectives obviously occasionally occur occurred occurring occurs of off often on only onto open opened
opening opens or order ordered ordering orders other others otherwise ought out outer outside outward over
overall own pace paced pacing paid part partially particular particularly partly parts past patience patient
patiently pattern patterns pause paused pauses pausing pay paying pays perhaps period periods persistence
persistent phrase phrases pick picture pictures piece pieces place placed places placing plan planned planning
plans play playful playing plays plenty polish polished polishes polishing position positioned positioning
positions possible possibly posture practice practices practicing practise practised practising precisely
prefer preferred preferring prefers preparation prepare prepared prepares preparing present presently press
pressed presses pressing pressure pretty prevent prevented preventing prevents previous previously principle
principles probably problem problems produce produced produces producing proof proper properly protect
protected protecting protects prove proved proven proves proving pull pulled pulling pulls purely purpose
purposes push pushed pushes pushing put puts putting quick quicker quickest quickly quiet quieter quietest
quietly quit quite quits quitting raise raised raises raising ran rang rarely rather reach reached reaches
reaching read reading reads ready real really rear reason reasons rebuild rebuilding rebuilds recent recently
recommend recommendation recommended recommending recommends redo redoes redoing redone reduce reduced reduces
reducing refine refined refines refining regular regularity regularly relax relaxation relaxed relaxes
relaxing release released releases releasing relied relies rely relying remain remained remaining remains
remember remembered remembering remembers remind reminded reminder reminders reminding reminds remove removed
removes removing renew renewed renewing renews repeat repeated repeatedly repeating repeats replace replaced
replaces replacing reposition repositions require required requires requiring rest restart restarted
restarting restarts rested resting rests result resulting results resume resumed resumes resuming rethink
rethinking rethinks retried retries retry retrying return returned returning returns reveal revealed revealing
reveals review reviewed reviewing reviews revise revised revises revising revisit revisited revisiting
revisits rework reworked reworking reworks rhythm right ring ringing rings rise risen rises rising rock rocked
rocking rocks roll rolled rolling rolls rose rotate rotated rotates rotating rotation rough rougher roughly
routine routines rub rubbed rubbing rubs rule rules run rung running runs same sang sat schedule scheduled
schedules scrape scraped scrapes scraping seat seated section sections see seeing seem seeming seems sees
seldom send sending sends sense senses sent separate separated separately separates separating sequence
sequences session sessions set sets settle settled settles settling several shake shaken shakes shaking shall
shallow shape shaped shapes shaping shared she she'll she's shift shifted shifting shifts shook short shorter
shortest should shoulder shoulders shouldn't show showed showing shown shows shrink side sides sideways sign
signal signaling signalled signals signs similarly simple simpler simplest simplicity simplified simplifies
simplify simplifying simply since sing singing sings sit sits sitting situation situations size sizes skip
skipped skipping skips slid slide slides sliding slight slightest slightly sloppy slow slowed slower slowest
slowing slowly slowness slows small smaller smallest smooth smoother smoothest smoothly smoothness so soft
soften softened softening softens softer softest softly solution solutions solve solved solves solving some
somebody somehow someone something sometimes somewhat somewhere song songs soon sort sorts sound sounding
sounds space spaces spacing span spanned spanning spans speak speaking speaks specific specifically sped speed
speeding speeds speedy spin spinning spins spoke spoken spread spreading spreads spun squeeze squeezed
squeezes squeezing stability stable stand standing stands start started starting starts stay stayed staying
stays steadied steadier steadies steadily steadiness steady steadying step stepped stepping steps stick
sticking sticks stiff stiffer stiffness still stood stool stop stopped stopping stops straight straighten
straightens strategies strategy strength stretch stretched stretches stretching strike strikes striking strong
stronger strongest struck structure structured structures stuck studied studies study studying such sudden
suddenly suggest suggested suggesting suggestion suggestions suggests suit suitable suited suiting suits sung
support supported supporting supports suppose supposed supposes supposing sure surely sway swayed swaying
sways swing swinging swings switch switched switches switching swung take taken takes taking talk talked
talking talks target targeted targeting targets taught teach teacher teachers teaches teaching technique
techniques tempo tense tension test tested testing tests than that that'll that's the their theirs them
themselves then there there'll there's thereafter thereby therefore these they they'll they're they've thick
thicker thin thing things think thinking thinks thinner this those though thought thoughtful thoughtfully
thoughts threw through throughout throw throwing thrown throws thumb thumbs thus tidier tidy tight till tilt
tilted tilting tilts time times timing timings tiny tip tips tire tired tires tiring to today together
tomorrow tonight too took tool tools top totally touch touched touches touching toward towards train trained
training trains transfer transferred transferring transfers transition transitioned transitioning transitions
trial trick trickier tricks tricky tried tries trouble troubles true truly trust trusted trusting trusts try
trying turn turned turning turns tweak tweaked tweaking tweaks twist twisted twisting twists type types
typically uncertain unclear uncomfortable under underneath understand understanding understands understood
uneven unevenly unless unlike unlikely unlock unsure until up upon upper upright upward use used useful
useless uses using usual usually valuable value values variation variations varied varies variety various vary
varying very visual visualise visualize visualizes visualizing voice voices wait waited waiting waits walk
walked walking walks want wanted wanting wants warm warmed warming warms watch watched watches watching way
ways weak weaker weakest weakness week weekly weeks well went what what's whatever when whenever where where's
whereas wherever which whichever while who who's whoever whom whomever whose why wide wider widest will wish
wished wishes wishing with within without wobble wobbled wobbles wobbling won't word words work worked working
works worried worries worry worrying worse worst worth worthwhile would wouldn't wrap wrapped wrapping wraps
wrist wrists write writes writing written wrong wrote year yearly years yesterday yet
`;

/** practice, learning and the mind: 546 words. */
const FIELD_PRACTICE_LEARNING_AND_THE_MIND = `
accidental accidents accompanies accompaniment accompany accompanying adaptable adaptation additional
additionally afraid alert anxiety anxious assess assessed assesses assessing assessment attempted attempting
attentive attentively attitude attitudes audience audiences backing band bandmate bandmates bands belief bore
bores builder calmed calmest calming calmness calms challenged chorus choruses chunking clarity cleaning
commonly company complete completed completes completing confidently continuous controllable copied copies
copy copying crisper crispest crisply critical critically criticise criticism criticize curiosity curious
curiously decrease decreased decreases decreasing demonstrate demonstrated demonstrates demonstrating
dependable development diary difference differences distant divide divided divides dividing drag dragging
drags earliest effect effective effectively effects efficiency efficient efficiently embarrassed embarrassing
energetic entire essential evaluate evaluated evaluates evaluating evaluation evenness exhausted exhausting
expectation expectations explained explanation fail failed failing fails failure false familiar fear fearful
fears feedback flexibly fluency fluent fluently fluid fluidly forceful forces fresh fresher friend friends
frustrate frustrated frustrates frustrating frustration funny groove grooves grooving haste hasty heavily
hopeful ignore ignored ignores ignoring imitate imitated imitates imitating imitation impatience impatient
importance imprecise improvements inaccurate inconsistent incorrect incorrectly instantly instruct instructed
instructing instruction instructions instructs intend intended intending intends intro intros isolate isolated
isolates isolating jam jammed jamming jams job jot jots jotting journal journals judge judged judgement judges
judging judgment knowledge laziness lazy lick licks listed listener log logged logging logs loop looped
looping loops lyric lyrics main map mapped mapping maps master mastered mastering masters mastery measure
measured measurement measures measuring melodic melodies melody memories memorise memorised memorises
memorising memorize memorized memorizes memorizing memory messier metronome metronomes mimic mimicking mimics
mindfully mindfulness mindset miss misses missing mistaken motivate motivates motivating nearer nearest neat
neater neatest neatly negative negatively nervous nervously nervousness nightly none oftener old older oldest
openly openness optimistic organisation organise organised organises organising organization organize
organized organizes organizing outline outlined outlines outlining outro outros overdo overdoes overdoing
overdone overplay overplaying overthink overthinking overthinks overwhelm overwhelmed overwhelming overwhelms
partial partner partners passage passages patterned perform performed performing performs pessimistic phrasing
picked picking picks playable playalong positive positively practical practically practiced practises precise
precision predict predictable predictably predicts pressured pressures primary progress progressed progresses
progressing progression progressive progressively pulse pulses pulsing purposeful purposefully random randomly
rapid rapidly react reacted reacting reaction reacts readiness realise realises realising realize realizes
realizing recall recalling recalls recognise recognises recognising recognize recognizes recognizing record
recorded recording recordings records reflex reflexes refresh refreshed refreshing relaxedly reliability
reliable reliably rep repeatable repetition repetitions repetitive reps respond responded responding responds
response responsive restful rhythmic rhythms riff riffs rightly rigid rigidly robust roughness rush rushes
rushing scared scheduling secure secured securely security self selves sensed sensing sequenced shaky shorten
shortening shortens shy similar skilful skill skilled skillful skills sleep sleeping sleeps sleepy slept slip
slipping slips sloppier sloppily sloppiness solid solidity solidly sooner split splits splitting stably stage
stages steadiest stiffly strange strengthen strengthening strengthens stress stressed stresses stressful
stressing strongly structuring struggle struggles struggling stumble stumbles stumbling sturdy succeed
succeeded succeeding succeeds success successful successfully sureness surprise surprised surprises surprising
surprisingly task tasks teammate technical tempos tensely tensions tidiest tidily tighter tightest tightly
tightness timed timer tiredness tremble trembling trickiest trip tripping trips troubling unaware
uncomfortably uncontrolled unexpected unexpectedly unfamiliar unpredictable unstable unsteadily unsteady
unusual usefully verse verses visualised visualises visualising visualized weakly when's whilst wobbly worker
writer wrongly
`;

/** the body, tone and touch, rhythm and feel, the instrument: 292 words. */
const FIELD_THE_BODY_TONE_AND_TOUCH_RHYTHM_AND_FEEL_THE_INSTRUMENT = `
accelerate accelerates accelerating accent accented accenting accents action alternately amp amplifier
amplifiers amps angled arch arches arching arpeggio arpeggios arrive arrives arriving articulate articulated
articulates articulation attack attacks backbeat backbeats barre barres bass basses bassists boomy bright
brighter brightness cabinet cable cables capo capos chairs chord chords clock compact compressor corner curves
curving cycle cycles cymbal cymbals damp damped dampen dampened dampening dampens damping damps dark darker
dead decay decaying decays dial dials dig digging digs distortion downbeat downbeats downstroke downstrokes
drum drums dull duller dynamic dynamics economy emphasis emphasise emphasises emphasize emphasizes fat fatigue
fingerboard fingernail fingernails fingerpicking fingerstyle flick flicking flicks fret fretboard frets
fretted fretting gauge gauges ghost ghosted ghosts grid guitar guitarists guitars hammer hammering hammers
hang hanging hangs harsh harsher hat hats headstock height hiss hover hovering hovers hybrid index jack kick
kicks knee knees knob knobs knuckle knuckles land landing lands lap legato lilt looper minimal muddy mute
muted mutes muting nail nails noise noises noisy nut offbeat offbeats overdrive paces palm palms pedal
pedalboard pedals pickup pickups pinch pinches pinching pinkies pinky plectrum plectrums pluck plucking plucks
plug plugs pocket pop popping pops power punch punchy rake rakes raking rattle rattles rattling repositioning
reverb rhythmically round rounded rounder rubato saddle scale scales shuffle shuffles silence silences silent
slap slapping slaps slouch slouches slouching snap snapping snaps snare snares speaker speakers squeak
squeaking squeaks staccato straightening strap straps string strings stroke strokes strum strumming strums
subdivide subdivides subdividing subdivision subdivisions sustain sustained sustaining sustains sweep sweeping
sweeps sync synchronise synchronised synchronize synchronized syncopated syncopation thud thump thumps tick
ticks tinny tone tones track tracks tremolo trill trills unnecessary upbeat upbeats upstroke upstrokes vibrato
volume volumes wah warmer warmth wasted wave waves weight weights wire wires wood
`;

/** the leg's additions: 56 words. */
const FIELD_THE_LEG_S_ADDITIONS = `
aloud ample beginners burst bursts care cares caring creep creeping creeps embrace embraces embracing engage
engaged engages engaging enhance enhanced enhances enhancing ensure ensured ensures ensuring face faced faces
facing floor floors frequent frequently hesitation hesitations instrument instruments learners minimize
minimized minimizes minimizing musicians offs ons players relieve relieved relieves relieving students vibrate
vibrated vibrates vibrating
`;

/**
 * Leg c3ce's additions (the orchestrator's list, read from the Studio model's
 * refused answers): ten words and their written-out inflections; after the
 * fresh reader's review, "waist" (the model's "bend at the waist" is wrong
 * advice) and "lowest" (a string by its place) came off again, so eight stay.
 * Off: key, solo, was, multiple, whole, quantity, waist, lowest.
 */
const FIELD_C3CE_ADDITIONS = `
blocked blocking contact contacted contacting contacts endurance equally highlight highlighted highlighting
highlights qualities quality tensed tenses tensing width widths
`;

/**
 * Leg c3ce (the fresh reader's review): words that came OFF the list, because
 * the guard now refuses them anywhere (`proseGuard.ts`: the observation words
 * that make a claim about the player, judgement, an address). They stay in
 * their fields above as written; this list takes them out of every field.
 */
export const PROSE_VOCABULARY_OFF: ReadonlySet<string> = new Set(
  `
already anymore apparently appear appeared appears becoming clearly currently friend friends getting improvement
improvements improving improved kept keeps lately lazy looks now obviously progress progressing recently seem seems
sloppy solid sounds today tonight yet here waist waists lowest clock clocks
again weak weaker uneven unevenly sloppily late missing badly well good nearest closest furthest farthest fix fixing
correct correcting improve hour hours minute minutes week weeks month months full few several second seconds
`
    .split(/\s+/)
    .filter(Boolean),
);

const words = (field: string): string[] => field.split(/\s+/).filter((w) => w && !PROSE_VOCABULARY_OFF.has(w));

/** Every field, by name (for the test and the report). */
export const PROSE_VOCABULARY_FIELDS: Readonly<Record<string, readonly string[]>> = {
  "function and general words": words(FIELD_FUNCTION_AND_GENERAL_WORDS),
  "practice, learning and the mind": words(FIELD_PRACTICE_LEARNING_AND_THE_MIND),
  "the body, tone and touch, rhythm and feel, the instrument": words(FIELD_THE_BODY_TONE_AND_TOUCH_RHYTHM_AND_FEEL_THE_INSTRUMENT),
  "the leg's additions": words(FIELD_THE_LEG_S_ADDITIONS),
  "leg c3ce's additions": words(FIELD_C3CE_ADDITIONS),
};

export const PROSE_VOCABULARY: ReadonlySet<string> = new Set(Object.values(PROSE_VOCABULARY_FIELDS).flat());
