import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('public/ittinerary/index.html','utf8');
function logic(env={}){class DCLogic{constructor(){this.state={};}setState(v){this.state={...this.state,...v};}}const script=html.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];return new(vm.runInNewContext(script+'\nComponent',{DCLogic,...env}))({});}
test('both participant guide addresses serve a native document with working assets and anchors',()=>{
 assert.equal(readFileSync('public/itinerary/index.html','utf8'),html);assert.match(html,/Panduan Peserta · Beasiswa Pertamina 2026/);assert.doesNotMatch(html,/Elite Club|__bundler|hz:canvas|data-canvas-width|\$preview/);assert.match(html,/name="viewport"/);
 for(const [,path]of html.matchAll(/(?:src|href)="(\/(?:ittinerary\/assets|event-ui)\/[^"?]+)"/g))assert.ok(existsSync('public'+path),path);
 for(const [,id]of html.matchAll(/href="#([^"?]+)"/g))assert.ok(html.includes('id="'+id+'"'),id);
});
test('confirmed participant lookup matches names, campus, rooms and buses with direct group leader details',()=>{
 const data=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));
 const c=logic();assert.equal(c.renderVals().rooms.length,494);assert.equal(c.renderVals().empty,false);
 c.renderVals().setQ({target:{value:'  NABILA DEWI PUSPITASARI  '}});let found=c.renderVals().rooms;assert.equal(found.length,1);assert.equal(found[0].kamar,'2101');assert.equal(found[0].wisma,'Wisma 2');
 c.setState({q:'Bus 9'});found=c.renderVals().rooms;assert.equal(found.length,35);assert.ok(found.every(r=>r.armada==='Bus tambahan · 35 kursi'));
 c.setState({q:'2101'});assert.equal(c.renderVals().rooms.length,4);
 c.setState({q:'tidak-ada'});assert.equal(c.renderVals().empty,true);
 assert.equal(data.buses.length,9);assert.equal(data.buses.reduce((n,b)=>n+b.capacity,0),283);assert.equal(data.buses.reduce((n,b)=>n+b.passengers,0),283);assert.equal(data.buses.reduce((n,b)=>n+b.participants,0),269);
 assert.ok(data.buses.every(b=>b.passengers<=b.capacity));assert.equal(data.buses[8].capacity,35);assert.equal(data.buses[8].operator,'Bus tambahan');
 assert.equal(new Set(data.rooms.map(r=>r.nama.toLowerCase())).size,269);assert.equal(new Set(data.rooms.filter(r=>r.kamar).map(r=>r.kamar)).size,73);
 assert.ok(data.rooms.every(r=>Object.keys(r).every(k=>['nama','kampus','kamar','wisma','jk','bus','busGrha','meja','asbGroups','busSeat','busGrhaSeat','busGrhaName'].includes(k))));
 assert.equal(data.day2[0].time,'04.45');assert.equal(data.day2[1].time,'05.00–06.30');assert.equal(data.day2.at(-1).time,'20.30–20.45');
 assert.match(html,/Smart casual dan jas almamater kampus/);assert.match(html,/Casual nyaman/i);assert.match(html,/Kaos kegiatan, celana nyaman, sepatu tertutup/);
 assert.doesNotMatch(html,/59 peserta|295 awardee|05\.30|Kemeja berkerah|Kaos lengan panjang/);
});
test('five confirmed contacts follow the PDF bus assignments and the user-confirmed Patir alias',()=>{
 const expected=JSON.parse(readFileSync('public/event-data/pertamina-2026-lo.json','utf8'));const los=logic().renderVals().los;assert.equal(los.length,5);
 assert.deepEqual(Array.from(los,l=>({name:l.name,phone:l.phone.replace(/^\+/,''),bus:l.bus})),expected.map(l=>({name:l.name,phone:l.phone,bus:l.bus})));
 assert.deepEqual(Array.from(los,l=>l.alias),['Nava','Faiza','Patir','Dicky','Fadhil']);assert.equal(los[2].name,'Muhamad Tirta Fabiansyah');assert.ok(los.every(l=>l.has&&!l.none));
 const contact=readFileSync('public/tracker/kontak.html','utf8');for(const lo of expected){assert.ok(contact.includes(lo.name));assert.ok(contact.includes('https://wa.me/'+lo.phone));}
});

test('dated bus lookup matches grouped manifests and keeps day-specific filtering',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 assert.equal(d.busesGrha.length,5);assert.equal(d.busesGrha.reduce((n,b)=>n+b.passengers,0),271);assert.equal(d.busesGrha.reduce((n,b)=>n+b.participants,0),269);assert.equal(d.busesGrha.reduce((n,b)=>n+b.foundation,0),0);assert.equal(d.busesGrha.reduce((n,b)=>n+b.crew,0),2);
 assert.deepEqual(d.transportDays.map(d=>d.date),['2026-12-03','2026-12-04']);assert.ok(d.rooms.every(r=>/^Bus [1-9]$/.test(r.bus)&&(r.busGrha===null||/^Bus [1-5]$/.test(r.busGrha))));
 c.setState({q:'Nabila Dewi Puspitasari'});let v=c.renderVals();assert.equal(v.rooms[0].bus,'Bus 7');assert.equal(v.rooms[0].busGrha,'Bus 4');
 c.setState({q:'Bus 9'});v=c.renderVals();v.setBusDate({target:{value:'2026-12-04'}});assert.equal(c.renderVals().rooms.length,0);
 c.renderVals().setBusDate({target:{value:'2026-12-03'}});assert.equal(c.renderVals().rooms.length,35);
 c.setState({q:'Bus 4',busDate:'2026-12-04'});v=c.renderVals();assert.equal(v.rooms.length,55);assert.ok(v.rooms.every(r=>r.busGrha==='Bus 4'));assert.ok(v.rooms.some(r=>r.nama==='Nabila Dewi Puspitasari'));
 c.setState({busDate:'2026-12-03'});v=c.renderVals();assert.equal(v.rooms.length,25);assert.ok(v.rooms.every(r=>r.bus==='Bus 4'));assert.ok(!v.rooms.some(r=>r.nama==='Nabila Dewi Puspitasari'));
 assert.match(html,/id="bus-3des"/);assert.match(html,/id="bus-4des"/);assert.match(html,/3 Des · KHDTK/);assert.match(html,/4 Des · Grha/);
});

test('round-table presentation and filters are removed while participant lookup stays complete',()=>{
 const c=logic();assert.equal(c.renderVals().rooms.length,494);
 assert.doesNotMatch(html, /id="round-table"|id="round-table-filter"|class="participant-table"|href="#round-table"|Round table|round table|Pembagian meja|r\.meja|setTable/);
 c.setState({q:'Nabila Dewi Puspitasari'});let r=c.renderVals().rooms[0];
 assert.equal(r.kamar,'2101');assert.equal(r.roommateCount,4);assert.equal(r.pjName,'Nabila Dewi Puspitasari');assert.equal(r.bus,'Bus 7');assert.equal(r.groupContacts[0].number,17);
 c.setState({q:'Bus 4',busDate:'2026-12-04'});assert.equal(c.renderVals().rooms.length,55);
 assert.match(html,/Tanggal pembagian bus/);assert.match(html,/Lihat nomor kamar, bus, dan ketua kelompok/);
});

test('non-residential Chiara remains room-free and Sulthon lookup tolerates punctuation',()=>{
 const data=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 c.renderVals().setQ({target:{value:'Chiara Chantika Chairunisa'}});let rows=c.renderVals().rooms;assert.equal(rows.length,1);let r=rows[0];
 assert.equal(r.meja,19);assert.equal(r.kampus,'Universitas Indonesia');assert.equal(r.jk,'P');assert.equal(r.kamar,null);assert.equal(r.wisma,null);assert.equal(r.hasRoom,false);assert.equal(r.noRoom,true);assert.equal(r.bus,'Bus 4');assert.equal(r.busGrha,'Bus 4');
 assert.equal(data.rooms.filter(r=>r.kamar).length,268);assert.equal(data.rooms.filter(r=>!r.kamar).length,1);
 for(const [buses,key]of [[data.buses,'bus'],[data.busesGrha,'busGrha']]){
  assert.equal(buses.reduce((n,b)=>n+b.participants,0),269);
  for(const b of buses){assert.equal(b.participants,data.rooms.filter(r=>r[key]==='Bus '+b.number).length);assert.equal(b.passengers,b.participants+b.foundation+b.crew);assert.ok(b.passengers<=b.capacity);}
 }
 for(const q of ['M. Sulthon Syafiq Daniala Romli','M Sulthon Syafiq Daniala Romli','sulthon']){c.setState({q});rows=c.renderVals().rooms;assert.equal(rows.length,1);assert.equal(rows[0].meja,5);assert.equal(rows[0].bus,'Bus 2');assert.equal(rows[0].busGrha,'Bus 4');}
 assert.ok(data.roundTables.find(t=>t.number===5).names.includes('M. Sulthon Syafiq Daniala Romli'));assert.ok(data.roundTables.find(t=>t.number===19).names.includes('Chiara Chantika Chairunisa'));
 assert.match(html,/Tanpa menginap/);assert.match(html,/sc-if value="{{ r.hasRoom }}"/);
});

test('ASB groups preserve sheet membership, leader contacts and exact numeric filtering',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();let v=c.renderVals();
 assert.equal(d.sourceSheets.groups,'Group List');assert.equal(d.groupsSourceGid,'1563165160');assert.equal(d.asbGroups.length,25);assert.equal(d.asbGroups.reduce((n,g)=>n+g.members.length,0),494);
 assert.ok(d.asbGroups.every(g=>g.leader&&g.members.some(m=>m.nama===g.leader.nama&&m.peran==='Ketua Tim')));
 assert.equal(d.asbGroups.filter(g=>g.leader.phone).length,24);assert.equal(d.asbGroups[17].leader.nama,'Ahmad Irsyaduddin Brillianto');assert.equal(d.asbGroups[17].leader.phone,null);
 assert.equal(v.groups.length,25);v.setGroupQ({target:{value:'Tim 1'}});v=c.renderVals();assert.equal(v.groups.length,1);assert.equal(v.groups[0].number,1);assert.equal(v.groups[0].count,21);assert.equal(v.groups[0].phoneHref,'https://wa.me/6289668891166');
 c.setState({groupQ:'M Sulthon'});v=c.renderVals();assert.equal(v.groups.length,1);assert.equal(v.groups[0].number,1);assert.ok(v.groups[0].members.some(m=>m.nama==='M. Sulthon Syafiq Daniala Romli'));
 c.setState({groupQ:'18'});v=c.renderVals();assert.equal(v.groups.length,1);assert.equal(v.groups[0].hasPhone,false);assert.equal(v.groups[0].noPhone,true);assert.equal(v.groups[0].phoneHref,'');
 c.setState({groupQ:'tidak-ada-kelompok'});assert.equal(c.renderVals().groupsEmpty,true);
 c.setState({q:'Chiara',groupQ:''});v=c.renderVals();assert.equal(v.rooms[0].noGroup,true);assert.equal(v.rooms[0].meja,19);assert.equal(v.rooms[0].bus,'Bus 4');assert.equal(v.rooms[0].noRoom,true);
 const volunteer=d.asbGroups.filter(g=>g.members.some(m=>m.nama==='Ardi Maulana Ahmad'&&m.peran==='Volunteer'));assert.deepEqual(volunteer.map(g=>g.number),[13,14]);
});
test('group contacts remain limited to leaders and results include them without navigation',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 assert.ok(d.rooms.every(r=>!Object.hasOwn(r,'phone')));assert.equal(d.asbGroups.filter(g=>g.leader.phone).length,24);assert.ok(d.asbGroups.flatMap(g=>g.members).every(m=>!Object.hasOwn(m,'phone')));
 c.setState({q:'Nabila Dewi Puspitasari'});let r=c.renderVals().rooms[0];assert.equal(r.groupContacts.length,1);let g=r.groupContacts[0];assert.equal(g.number,17);assert.equal(g.leader.nama,'Mochamad Adi Krisnawan');assert.equal(g.phoneHref,'https://wa.me/628563298137');assert.equal(g.members.length,20);assert.equal(Object.hasOwn(r,'phone'),false);
 c.setState({q:'Ahmad Irsyaduddin Brillianto'});g=c.renderVals().rooms[0].groupContacts[0];assert.equal(g.number,18);assert.equal(g.noPhone,true);assert.equal(g.phoneHref,'');
 assert.doesNotMatch(html,/Kontak peserta|participant-contact|\br\.phone|openGroup\(/);assert.match(html,/Kelompok Aksi Sobat Bumi/);assert.match(html,/Lihat detail kelompok/);
});
test('room PJ uses the first resident with a phone and stays identical for roommates',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 assert.equal(Object.keys(d.roomPjs).length,73);assert.equal(Object.values(d.roomPjs).filter(p=>p.phone).length,73);
 for(const [key,pj] of Object.entries(d.roomPjs)){
  const residents=d.rooms.filter(r=>r.wisma+'-'+r.kamar===key);assert.ok(residents.length);assert.equal(pj.name,residents[key==='Wisma 2-2115'?1:0].nama);
  assert.ok(Number.isInteger(pj.sourceRow));assert.ok(pj.phone===null||/^628\d{8,12}$/.test(pj.phone));
 }
 c.setState({q:'2101'});const rows=c.renderVals().rooms;assert.equal(rows.length,4);
 for(const r of rows){assert.equal(r.hasPj,true);assert.equal(r.pjName,'Nabila Dewi Puspitasari');assert.equal(r.pjPhoneDisplay,'085251863417');assert.equal(r.pjPhoneHref,'https://wa.me/6285251863417');}
 c.setState({q:'2115'});for(const r of c.renderVals().rooms){assert.equal(r.pjName,'Farhan Fariz Rizqullah');assert.equal(r.hasPjPhone,true);assert.equal(r.noPjPhone,false);assert.equal(r.pjPhoneHref,'https://wa.me/6281285283520');}
 c.setState({q:'Brikita Rahel Silaban'});assert.equal(c.renderVals().rooms[0].kamar,'3106');assert.equal(c.renderVals().rooms[0].pjName,'Brikita Rahel Silaban');
 c.setState({q:'Chiara'});assert.equal(c.renderVals().rooms[0].hasPj,false);
 assert.equal((html.match(/class="participant-room-pj"/g)||[]).length,2);
});
test('lookup includes all roommates without changing bus, table, or non-residential data',()=>{
 const c=logic();c.setState({q:'Nabila Dewi Puspitasari'});let r=c.renderVals().rooms[0];
 assert.equal(r.roommateCount,4);assert.deepEqual(Array.from(r.roommates,m=>m.nama),['Nabila Dewi Puspitasari','Najwa Putri Indira Kusuma','Diva Nisa Nuruzulfah','Witri Suharyatin']);
 assert.equal(r.pjName,'Nabila Dewi Puspitasari');assert.equal(r.bus,'Bus 7');assert.equal(r.meja,27);
 c.setState({q:'2115'});for(const resident of c.renderVals().rooms){assert.equal(resident.roommateCount,4);assert.equal(resident.pjName,'Farhan Fariz Rizqullah');}
 c.setState({q:'Sulthon'});r=c.renderVals().rooms[0];assert.equal(r.roommateCount,3);assert.ok(r.roommates.some(m=>m.nama==='Resal Abdi Alhaqi'));
 c.setState({q:'2203'});for(const resident of c.renderVals().rooms)assert.equal(resident.roommateCount,8);
 c.setState({q:'Chiara'});r=c.renderVals().rooms[0];assert.equal(r.roommateCount,0);assert.equal(r.roommates.length,0);assert.equal(r.noRoom,true);
 assert.equal((html.match(/class="participant-roommates"/g)||[]).length,2);
});
test('arrival dialog opens with focus, closes cleanly and keeps the inline lookup',()=>{
 let focused=0,opened=0,closed=0,prevented=false;const dialog={open:false,showModal(){this.open=true;opened++;},close(){this.open=false;closed++;}};const input={focus(){focused++;}};const memberDetails={open:true};
 const c=logic({requestAnimationFrame:fn=>fn(),document:{getElementById:id=>id==='participant-search-dialog'?dialog:id==='participant-modal-search'?input:null,querySelectorAll:()=>[memberDetails]}});
 assert.equal(c.renderVals().modalHint,true);assert.equal(c.renderVals().modalResults,false);c.componentDidMount();assert.equal(dialog.open,true);assert.equal(opened,1);assert.equal(focused,1);
 c.renderVals().closeSearch();assert.equal(dialog.open,false);assert.equal(closed,1);c.renderVals().openSearch({preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(dialog.open,true);
 c.setState({busDate:'2026-12-03'});c.renderVals().setModalQ({target:{value:'Nabila'}});assert.equal(memberDetails.open,false);assert.equal(c.state.busDate,'2026-12-03');assert.equal(c.renderVals().modalResults,true);assert.equal(c.renderVals().modalHint,false);c.renderVals().searchKeyDown({key:'Escape',preventDefault(){}});assert.equal(dialog.open,false);
 assert.equal((html.match(/id="participant-search"/g)||[]).length,1);assert.equal((html.match(/id="participant-modal-search"/g)||[]).length,1);assert.match(html,/<dialog id="participant-search-dialog"/);assert.match(html,/aria-labelledby="participant-modal-title"/);assert.match(html,/aria-label="Tutup pencarian"/);assert.ok(html.indexOf('id="kamar"')<html.indexOf('id="rundown"'));
});

test('confirmed screenshot rooms and new Abdul Raziq stay consistent across lookup and room PJ',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 const expected=[['3106','Brikita Rahel Silaban',['Brikita Rahel Silaban','Vallerin Maleachi Sumbayak','Mulan Reihat En Nejad']],['3301','Syifa Rajiih',['Syifa Rajiih','Zakiati Latifa','Yoja Anjarwatussolekah']],['2312','M. Sulthon Syafiq Daniala Romli',['M. Sulthon Syafiq Daniala Romli','Resal Abdi Alhaqi','Abdul Raziq']]];
 for(const [room,pj,names] of expected){
  for(const name of names){c.setState({q:name});const r=c.renderVals().rooms.find(r=>r.nama===name);assert.ok(r);assert.equal(r.kamar,room);assert.equal(r.wisma,room==='2312'?'Wisma 2':'Wisma 3');assert.equal(r.pjName,pj);assert.equal(r.roommateCount,3);assert.deepEqual(Array.from(r.roommates,m=>m.nama),names);const stored=d.rooms.find(r=>r.nama===name);assert.equal(stored.kamar,room);}
 }
 c.setState({q:'3108'});assert.equal(c.renderVals().rooms.length,0);assert.equal(d.roomPjs['Wisma 3-3108'],undefined);
 c.setState({q:'Abdul Raziq'});const r=c.renderVals().rooms[0];assert.equal(r.hasBus,true);assert.equal(r.bus,'Bus 2');assert.equal(r.busGrha,'Bus 4');assert.equal(r.noGroup,false);assert.equal(r.groupContacts[0].number,1);assert.equal(r.hasPjPhone,true);
 assert.equal(d.rooms.length,269);assert.equal(new Set(d.rooms.filter(r=>r.kamar).map(r=>r.wisma+'-'+r.kamar)).size,73);
});

test('grouped seating covers every traveller once, keeps complete teams together and respects capacity',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 assert.deepEqual(JSON.parse(JSON.stringify(c.state.rooms)),d.rooms);assert.deepEqual(JSON.parse(JSON.stringify(c.state.groups)),d.asbGroups);
 const abdul=d.rooms.find(r=>r.nama==='Abdul Raziq');assert.deepEqual(abdul.asbGroups,[1]);assert.ok(d.asbGroups[0].members.some(m=>m.nama===abdul.nama));
 for(const [key,seatKey,buses,pf,crew] of [['bus','busSeat',d.buses,8,6]]){
  assert.equal(buses.reduce((n,b)=>n+b.participants,0),269);assert.equal(buses.reduce((n,b)=>n+b.foundation,0),pf);assert.equal(buses.reduce((n,b)=>n+b.crew,0),crew);
  const all=[];
  for(const b of buses){
   const assigned=d.rooms.filter(r=>r[key]==='Bus '+b.number);assert.equal(assigned.length,b.participants);assert.equal(b.passengers,b.participants+b.foundation+b.crew);assert.ok(b.passengers<=b.capacity);
   const listed=b.teamBlocks.flatMap(t=>t.members);assert.equal(listed.length,assigned.length);assert.equal(new Set(listed.map(m=>m.nama)).size,assigned.length);
   for(const t of b.teamBlocks){assert.equal(t.count,t.members.length);assert.equal(t.seatEnd-t.seatStart+1,t.count);assert.deepEqual(t.members.map(m=>m.seat),Array.from({length:t.count},(_,i)=>t.seatStart+i));}
   for(const m of listed){const r=assigned.find(r=>r.nama===m.nama);assert.ok(r);assert.equal(r[seatKey],m.seat);all.push(m.nama);}
   const seats=[...listed.map(m=>m.seat),...b.crewSeats,...b.foundationSeats];assert.equal(new Set(seats).size,b.capacity);assert.deepEqual(seats.sort((a,b)=>a-b),Array.from({length:b.capacity},(_,i)=>i+1));
  }
  assert.equal(new Set(all).size,269);assert.equal(all.length,269);
  for(const group of d.asbGroups){const travellers=d.rooms.filter(r=>r.asbGroups.includes(group.number));assert.equal(new Set(travellers.map(r=>r[key])).size,1,'Tim '+group.number);}
 }
 assert.equal((html.match(/class="bus-manifest"/g)||[]).length,14);assert.equal((html.match(/Kursi {{ r.busSeat }}/g)||[]).length,2);assert.equal((html.match(/Kursi {{ r.busGrhaSeat }}/g)||[]).length,2);
});

test('nine-bus searches default to 3 December and never merge the two dated manifests',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 assert.equal(c.renderVals().busDate,'2026-12-03');
 for(const b of d.buses){c.renderVals().setModalQ({target:{value:'Bus '+b.number}});let rows=c.renderVals().rooms;assert.equal(rows.length,b.participants);assert.deepEqual(Array.from(rows,r=>[r.nama,r.busSeat]),d.rooms.filter(r=>r.bus==='Bus '+b.number).sort((a,b)=>a.busSeat-b.busSeat).map(r=>[r.nama,r.busSeat]));}
 c.renderVals().setModalQ({target:{value:'Bus 1'}});assert.equal(c.renderVals().rooms.length,30);assert.equal(c.renderVals().rooms[0].nama,'Zacky Brayen Alversyah');assert.equal(c.renderVals().rooms[0].busSeat,2);
 c.renderVals().setBusDate({target:{value:'2026-12-04'}});assert.equal(c.renderVals().rooms.length,54);
 c.renderVals().setModalQ({target:{value:'bus1'}});assert.equal(c.renderVals().busDate,'2026-12-04');assert.equal(c.renderVals().rooms.length,54);
 c.renderVals().setBusDate({target:{value:'all'}});assert.equal(c.renderVals().busDate,'2026-12-03');assert.equal(c.renderVals().rooms.length,30);
 c.renderVals().setModalQ({target:{value:'Abdul Raziq'}});let r=c.renderVals().rooms[0];assert.equal(r.bus,'Bus 2');assert.equal(r.busSeat,14);assert.equal(r.busGrha,'Bus 4');assert.equal(r.busGrhaSeat,54);
 assert.doesNotMatch(html,/id="participant-modal-bus-date"/);assert.match(html,/id="bus-date-filter"/);assert.doesNotMatch(html,/Kedua tanggal|class="roster-advanced"/);
});

test('name lookup covers the full ASB directory without inventing transport or accommodation',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();const normalize=v=>v.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const all=c.renderVals().rooms;const index=new Map(all.map(r=>[normalize(r.nama),r]));
 assert.equal(all.length,494);assert.equal(index.size,494);assert.equal(all.filter(r=>r.groupOnly).length,225);
 for(const group of d.asbGroups)for(const member of group.members){const r=index.get(normalize(member.nama));assert.ok(r,member.nama);assert.ok(r.groupContacts.some(g=>g.number===group.number));}
 for(const r of all.filter(r=>r.groupOnly)){assert.equal(r.hasRoom,false);assert.equal(r.noRoom,false);assert.equal(r.hasBus,false);assert.equal(r.hasPj,false);assert.equal(r.roommates.length,0);assert.equal(Object.hasOwn(r,'phone'),false);assert.ok(r.hasGroup);}
 c.renderVals().setModalQ({target:{value:'Abduh Syukur'}});let r=c.renderVals().rooms[0];assert.equal(c.renderVals().rooms.length,1);assert.equal(r.nama,'Abduh Syukur');assert.equal(r.groupOnly,true);assert.equal(r.groupContacts[0].number,1);assert.equal(r.groupContacts[0].leader.nama,'Brikita Rahel Silaban');assert.equal(r.groupContacts[0].phoneHref,'https://wa.me/6289668891166');
 c.renderVals().setQ({target:{value:'Neila Faaizah Asynur'}});r=c.renderVals().rooms[0];assert.equal(r.kampus,'Universitas Pertamina');assert.equal(r.groupContacts[0].number,1);
 c.renderVals().setModalQ({target:{value:'Ardi Maulana Ahmad'}});let found=c.renderVals().rooms;assert.equal(found.length,1);assert.deepEqual(Array.from(found[0].groupContacts,g=>g.number),[13,14]);
 c.renderVals().setModalQ({target:{value:'Chiara Chantika Chairunisa'}});r=c.renderVals().rooms[0];assert.equal(r.noRoom,true);assert.equal(r.noGroup,true);assert.equal(r.hasBus,true);
 assert.equal(d.rooms.length,269);assert.doesNotMatch(html,/id="participant-modal-bus-date"/);
});

test('Grha manifest follows every source row and lookup uses source names without LO or team labels',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));
 const source=JSON.parse(readFileSync('tests/fixtures/grha-bus-list-2026-12-03.json','utf8'));
 const c=logic();const section=html.slice(html.indexOf('id="bus-4des"'),html.indexOf('<article class="card fleet-card bin-ilyas-card">'));
 assert.doesNotMatch(section,/LO:|bus-lo|bus-team-summary|Tim \d|Tim PF|Duduk bersama tim/);
 const actualNames=[...section.matchAll(/<li[^>]*><span class="bus-seat-number">(\d+)<\/span><span>(.*?)<\/span><\/li>/g)].map(m=>[Number(m[1]),m[2]]);
 const expected=[];
 for(const b of d.busesGrha){
  const rows=source.filter(r=>r.bus===b.number).map(r=>({...r}));assert.equal(rows.length,59);if(b.number===4){for(const [seat,nama] of [[54,'Abdul Raziq'],[55,'Chiara Chantika Chairunisa']]){assert.equal(rows[seat-1].category,'Slot');rows[seat-1]={...rows[seat-1],nama,category:'Peserta'};}}
  assert.deepEqual(b.manifest,rows.map((r,i)=>({seat:i+1,nama:r.nama,category:r.category,sourceRow:r.row})));
  expected.push(...b.manifest.map(m=>[m.seat,m.nama.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#x27;')]));
  assert.equal(b.passengers+b.vacant,b.capacity);assert.equal(b.foundation,0);
  const seats=[...b.manifest.filter(m=>m.category==='Peserta').map(m=>m.seat),...b.crewSeats,...b.vacantSeats];assert.equal(new Set(seats).size,59);
  c.setState({q:'Bus '+b.number,busDate:'2026-12-04'});
  assert.deepEqual(Array.from(c.renderVals().rooms,r=>[r.nama,r.busGrhaSeat]),b.manifest.filter(m=>m.category==='Peserta').map(m=>[m.nama,m.seat]));
 }
 assert.deepEqual(actualNames,expected);assert.equal(d.busesGrha.reduce((n,b)=>n+b.vacant,0),24);
 for(const name of ['Abdul Raziq','Chiara Chantika Chairunisa']){c.setState({q:name});const r=c.renderVals().rooms[0];assert.equal(r.hasBusGrha,true);assert.equal(r.hasBusKhdtk,true);assert.equal(r.busGrha,'Bus 4');assert.equal(r.busGrhaSeat,name==='Abdul Raziq'?54:55);}
 c.setState({q:'Muhammad Naufal Khoiron',busDate:'2026-12-04'});let r=c.renderVals().rooms[0];assert.equal(c.renderVals().rooms.length,1);assert.equal(r.nama,'Muhammad Naufal Khoiron');assert.equal(r.busGrha,'Bus 1');assert.equal(r.busGrhaSeat,3);
 c.setState({busDate:'2026-12-03'});assert.equal(c.renderVals().rooms[0].nama,'Muhammad Naufal');
 assert.equal((html.match(/sc-if value="{{ r.hasBusGrha }}"/g)||[]).length,2);
});
