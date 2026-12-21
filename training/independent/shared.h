using U=unsigned int;
using B=unsigned char;
using R=double;
constexpr U N=134178,H=56,C=43,L=128,T=128,MAXE=12,CAP=262144;
enum Action{LEFT=1,RIGHT,WING,HIT,EAT,DIG,PLACE,LIFT,SECRETE,MATING_OPEN,LAY,MATING_CLOSE,COLLECT,CHOP,WOOD,STONE,ORE,CARRY,DISMANTLE,STORE,WITHDRAW,WATER,SMELT,POTTERY,UNLOAD,KILN,BUCKET,CHEST,FENCE,INSTALL,GATE,OPEN,CLOSE,BUILD,SOW,HARVEST,IRRIGATE,REVERSE,DESCEND,REST,DRINK,DEFEND,CONTACT,MATE,HATCH,DEATH,MATING_STEP};
enum Item{Rock=1,Timber,Soil,Mineral,Copper,Food,Meat,Water,Seed,Post,Pot};
enum Cause{Starve=1,Bat,Rabbit,Fly,Old};
// Material IDs above the original 1..11. Tool kinds use a distinct range.
enum Extra { Board=12, Rod, Chisel, Axe, Pickaxe, BronzeAxe, BronzePick };
enum Result { RAWBOARD=1,RAWROD,MAKE_CHISEL,CARVE,REMOVE_TABLE,TAKE_TOOL,PUT_TOOL,
 TAKE_PART,PUT_PART,PORTABLE_DROP,CHARGE,STOKE,IGNITE,REMOVE_BLOCK,PLACE_POST,
 REMOVE_STATION,TAKE_FROM_KILN,ASSEMBLE,TURN_GATE,MAKE_GATE,PLANT,POUR,FILL,IRRIGATE_FIELD,GET_LOOSE,PUT_BLOCK,
 PLACE_STATION,PUT_STORE,GET_STORE,HARVEST_RAW,REMOVE_POST,DROP_LOOSE };
struct BuildPlan{U site[25],mask[25],size,count,recipe,root,stamp;};


struct Tool{U type,items[14],whole,ready,product,uid,life,bin[4],qty[4],fire,charge,firing;};
struct Cell{
 R height,natural,tree,bed;
 U vacant,wet,node,fruit,farm,fruitID,meat,crop,irrigated,bare,cleared,stack,fence,gate,lock,rev;
 Tool station,package;U loose[14],slab,rim,placed,part,productCount,resume;
};
struct Mob{R x,z,y,dir,phase,hp;U nextStep,graze,angry,owner,attacker,next;};
// Counters only; these arrays are never inputs to the controller.
constexpr U OpFields=19,OpRows=128;
enum Metric { Frames,Segments,ReadyFrames,IntentFrames,ReadyIntent,Chosen,StartJobs,ResumeJobs,Stops,Conflicts,LostContact,Expired,FinishJobs,GainZero,GainSum,Credited,ScaleSum,Timeouts,Writes };


struct Event{int anchor,end,cache;U kind;R gain;U credited,operation;};
struct Egg{U start,partner,gen,other,bank,hatch;};
struct Life{U id,mother,father,donor,source,depth,sex,born,died,cause,meals;};
struct Nest{Life child;U due;R x,z;};
struct Field{Life log[20000];Nest eggs[128];U widths[32][C],total,waiting,blocked,alive;};
struct Body{
 U previousOp[43],previousTarget[43];
 Life pedigree,child;
 R x,z,y,angle,speed,vy,energy,hp,hunger,gut,pain,previous,vocal[20],ax,az,ay,aa;
 R trace[C],slow[26],prev[26],signal[C];
 U width[C],count[C],read[C],last[48],hand,generation,life,dead,foe,lastDamage,hurt,impact,hitAnchor,swing,cool,rest,defend,defendAnchor,defendTime;
 BuildPlan batch;R price;U slot,op,unit,unitTicks,renew,stationID,fruitKey,swingTool;
 U maintainUntil,anchors[128],anchorCount;
 U gather,job,due,start,target,version,item,toolID,jobAnchor;
 R paid;
 Tool tool;
 U secretion,openTicks,openStart,openAnchor,locked,partner,steps,laid,bank;
 Egg carrying,egg[3];
 U foodSince,eggOffset,nev;Event ev[MAXE];
};
struct Puff{R x,y,z;U owner,tick;};
struct Pulse{R x,z,power,y;U tick,solid;};
struct World{
 U operations[40],byFly[32*40],products[32];
 Pulse pulses[256];U np;
 Puff puff[1024];U head,tail;
 U injected,tick,z,work,spikes,events,randomID,serial,failed,night,wild,foodID;
 unsigned long long updates,up,down,fired;
 R credit,healed,fuel,rations,labor,combat,flight;
 U cancelled[32*48],pickedFood[32],heldEaten[32],gathered[43],count[48],death[6],kills[6],drops[6],meals,meatMeals,seedDrops,farm,ripe,wet,grass,raids,retorts;
 U handMeals,hungryReady,hungryIntent,emptyEat,foodWait,foodResponses,mealRewards;
 U started,interrupted,invalid,denied,blockedHits,contacts,matings,laid,hatched,lost,eggStarved,revived,copper,pots,signals,anchors,positives,negatives;
 U flood[4096],crops[4096],nc,fixtures[4096],nf;
 R costs[C*2];Mob mobs[50];U cacheSize[96];U trials,peakContact,kcTransmissions,actors,kcByGroup[6],secreteToOpen,openToSecrete;
};
struct EyeHit{R luminance,change,red,nearValue,block,field;};
struct DeltaCell{U id;Cell cell;};
struct ChangeList{U n;DeltaCell entries[4096];};
constexpr U overlayWords=12288;
constexpr U GROW=2048;
struct Bud{U pre,post;R weight;U next,hits;};
struct Task{
 U* metrics;
 U round,globalOffset,*trial;
 Bud* buds;U* heads;U* stampRound;
 U *xOffset,*xOut,*xBit,*xReady;
 ChangeList* changes;Cell* before;
 float *air;R *recHistory;R *packet,*staticTable;EyeHit *hits;U *eyeGen,*active;
 Field* field;U founders,scene,level,variant,females;Funnel* flow;U* recent;U* spikesTotal;U qty,e,n,words,seed,nfixed,all,learn,side,paired;
 U *xr,*xs,*lastFire;R *xw;B *isKC;
 U *row,*src,*out,*index,*dst,*offset,*bits,*stamp,*work,*spikes,*until,*hist,*top,*fixed,*voice;
 unsigned short* port;
 B *channel,*always;
 R *w,*base,*v,*rates,*score,*pos,*neg,*decay;
 U *edges,*sizes,*digest;
 Body* body;World* world;
 Cell *cells;R *input,*saved;U* keys;
};
