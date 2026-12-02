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
test('confirmed participant lookup matches names, campus, rooms and buses with the owner-requested participant contacts',()=>{
 const data=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));
 const c=logic();assert.equal(c.renderVals().rooms.length,268);assert.equal(c.renderVals().empty,false);
 c.renderVals().setQ({target:{value:'  NABILA DEWI PUSPITASARI  '}});let found=c.renderVals().rooms;assert.equal(found.length,1);assert.equal(found[0].kamar,'2101');assert.equal(found[0].wisma,'Wisma 2');
 c.setState({q:'Bus 9'});found=c.renderVals().rooms;assert.equal(found.length,34);assert.ok(found.every(r=>r.armada==='Bus tambahan · 35 kursi'));
 c.setState({q:'2101'});assert.equal(c.renderVals().rooms.length,4);
 c.setState({q:'tidak-ada'});assert.equal(c.renderVals().empty,true);
 assert.equal(data.buses.length,9);assert.equal(data.buses.reduce((n,b)=>n+b.capacity,0),283);assert.equal(data.buses.reduce((n,b)=>n+b.passengers,0),283);assert.equal(data.buses.reduce((n,b)=>n+b.participants,0),268);
 assert.ok(data.buses.every(b=>b.passengers<=b.capacity));assert.equal(data.buses[8].capacity,35);assert.equal(data.buses[8].operator,'Bus tambahan');
 assert.equal(new Set(data.rooms.map(r=>r.nama.toLowerCase())).size,268);assert.equal(new Set(data.rooms.filter(r=>r.kamar).map(r=>r.kamar)).size,73);
 assert.ok(data.rooms.every(r=>Object.keys(r).every(k=>['nama','kampus','kamar','wisma','jk','bus','busGrha','meja','phone','asbGroups'].includes(k))));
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

test('both dated bus allocations stay visible and date filtering does not mix manifests',()=>{
 const data=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 assert.equal(data.busesGrha.length,5);assert.equal(data.busesGrha.reduce((n,b)=>n+b.passengers,0),295);assert.equal(data.busesGrha.reduce((n,b)=>n+b.participants,0),268);assert.equal(data.busesGrha.reduce((n,b)=>n+b.foundation,0),22);assert.equal(data.busesGrha.reduce((n,b)=>n+b.crew,0),5);assert.ok(data.busesGrha.every(b=>b.capacity===59&&b.passengers<=b.capacity));
 assert.deepEqual(data.transportDays.map(d=>d.date),['2026-12-03','2026-12-04']);assert.ok(data.rooms.every(r=>/^Bus [1-9]$/.test(r.bus)&&/^Bus [1-5]$/.test(r.busGrha)));
 c.setState({q:'Nabila Dewi Puspitasari'});let v=c.renderVals();assert.equal(v.rooms[0].bus,'Bus 6');assert.equal(v.rooms[0].busGrha,'Bus 4');
 c.setState({q:'Bus 9'});v=c.renderVals();v.setBusDate({target:{value:'2026-12-04'}});assert.equal(c.renderVals().rooms.length,0);assert.equal(c.renderVals().empty,true);
 c.renderVals().setBusDate({target:{value:'2026-12-03'}});assert.equal(c.renderVals().rooms.length,34);
 c.setState({q:'Bus 4',busDate:'2026-12-04'});v=c.renderVals();assert.equal(v.rooms.length,54);assert.ok(v.rooms.every(r=>r.busGrha==='Bus 4'));assert.ok(v.rooms.some(r=>r.nama==='Nabila Dewi Puspitasari'));
 c.setState({busDate:'2026-12-03'});v=c.renderVals();assert.equal(v.rooms.length,29);assert.ok(v.rooms.every(r=>r.bus==='Bus 4'));assert.ok(!v.rooms.some(r=>r.nama==='Nabila Dewi Puspitasari'));
 assert.match(html,/id="bus-3des"/);assert.match(html,/id="bus-4des"/);assert.match(html,/3 Des · KHDTK/);assert.match(html,/4 Des · Grha/);
});

test('round-table assignments cover every participant once and combine safely with lookup filters',()=>{
 const data=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 assert.equal(data.sourceSheets.roundTables,'Round Table List');assert.equal(data.roundTables.length,50);
 assert.equal(data.roundTables.reduce((n,t)=>n+t.participants,0),268);
 const names=data.roundTables.flatMap(t=>t.names);assert.equal(names.length,new Set(names).size);
 for(const t of data.roundTables){assert.equal(t.names.length,t.participants);assert.equal(t.participants,(t.number<=17||t.number===19)?6:5);for(const name of t.names)assert.equal(data.rooms.find(r=>r.nama===name).meja,t.number);assert.ok(html.includes('id="meja-'+t.number+'"'));}
 assert.equal(c.renderVals().rooms.length,268);
 c.renderVals().setTable({target:{value:'1'}});assert.equal(c.renderVals().rooms.length,6);assert.ok(c.renderVals().rooms.every(r=>r.meja===1));
 c.setState({table:'27',q:'Nabila Dewi Puspitasari'});let v=c.renderVals();assert.equal(v.rooms.length,1);assert.equal(v.rooms[0].meja,27);assert.equal(v.rooms[0].bus,'Bus 6');assert.equal(v.rooms[0].busGrha,'Bus 4');
 c.renderVals().setTable({target:{value:'1'}});assert.equal(c.renderVals().rooms.length,0);assert.equal(c.renderVals().empty,true);
 c.setState({table:'all',q:'Bus 4',busDate:'2026-12-04'});assert.equal(c.renderVals().rooms.length,54);
 c.setState({table:'50',q:''});assert.equal(c.renderVals().rooms.length,5);assert.ok(c.renderVals().rooms.every(r=>r.meja===50));
 assert.match(html,/id="round-table"/);assert.match(html,/Round table<\/span><strong>Meja {{ r.meja }}/);
});

test('non-residential Chiara uses released PF slots and Sulthon lookup tolerates punctuation',()=>{
 const data=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 c.renderVals().setQ({target:{value:'Chiara Chantika Chairunisa'}});let rows=c.renderVals().rooms;assert.equal(rows.length,1);let r=rows[0];
 assert.equal(r.meja,19);assert.equal(r.kampus,'Universitas Indonesia');assert.equal(r.jk,'P');assert.equal(r.kamar,null);assert.equal(r.wisma,null);assert.equal(r.hasRoom,false);assert.equal(r.noRoom,true);assert.equal(r.bus,'Bus 7');assert.equal(r.busGrha,'Bus 4');
 assert.equal(data.rooms.filter(r=>r.kamar).length,267);assert.equal(data.rooms.filter(r=>!r.kamar).length,1);
 for(const [buses,key]of [[data.buses,'bus'],[data.busesGrha,'busGrha']]){
  assert.equal(buses.reduce((n,b)=>n+b.participants,0),268);
  for(const b of buses){assert.equal(b.participants,data.rooms.filter(r=>r[key]==='Bus '+b.number).length);assert.equal(b.passengers,b.participants+b.foundation+b.crew);assert.ok(b.passengers<=b.capacity);}
 }
 assert.equal(data.buses[6].foundation,1);assert.equal(data.buses[6].participants,30);assert.equal(data.busesGrha[3].foundation,4);assert.equal(data.busesGrha[3].participants,54);
 for(const q of ['M. Sulthon Syafiq Daniala Romli','M Sulthon Syafiq Daniala Romli','sulthon']){c.setState({q});rows=c.renderVals().rooms;assert.equal(rows.length,1);assert.equal(rows[0].meja,5);assert.equal(rows[0].bus,'Bus 7');assert.equal(rows[0].busGrha,'Bus 4');}
 assert.ok(data.roundTables.find(t=>t.number===5).names.includes('M. Sulthon Syafiq Daniala Romli'));assert.ok(data.roundTables.find(t=>t.number===19).names.includes('Chiara Chantika Chairunisa'));
 assert.match(html,/Tanpa menginap/);assert.match(html,/sc-if value="{{ r.hasRoom }}"/);
});

test('ASB groups preserve sheet membership, leader contacts and exact numeric filtering',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();let v=c.renderVals();
 assert.equal(d.sourceSheets.groups,'Group List');assert.equal(d.groupsSourceGid,'1563165160');assert.equal(d.asbGroups.length,25);assert.equal(d.asbGroups.reduce((n,g)=>n+g.members.length,0),493);
 assert.ok(d.asbGroups.every(g=>g.leader&&g.members.some(m=>m.nama===g.leader.nama&&m.peran==='Ketua Tim')));
 assert.equal(d.asbGroups.filter(g=>g.leader.phone).length,24);assert.equal(d.asbGroups[17].leader.nama,'Ahmad Irsyaduddin Brillianto');assert.equal(d.asbGroups[17].leader.phone,null);
 assert.equal(v.groups.length,25);v.setGroupQ({target:{value:'Tim 1'}});v=c.renderVals();assert.equal(v.groups.length,1);assert.equal(v.groups[0].number,1);assert.equal(v.groups[0].count,20);assert.equal(v.groups[0].phoneHref,'https://wa.me/6289668891166');
 c.setState({groupQ:'M Sulthon'});v=c.renderVals();assert.equal(v.groups.length,1);assert.equal(v.groups[0].number,1);assert.ok(v.groups[0].members.some(m=>m.nama==='M. Sulthon Syafiq Daniala Romli'));
 c.setState({groupQ:'18'});v=c.renderVals();assert.equal(v.groups.length,1);assert.equal(v.groups[0].hasPhone,false);assert.equal(v.groups[0].noPhone,true);assert.equal(v.groups[0].phoneHref,'');
 c.setState({groupQ:'tidak-ada-kelompok'});assert.equal(c.renderVals().groupsEmpty,true);
 c.setState({q:'Chiara',groupQ:''});v=c.renderVals();assert.equal(v.rooms[0].noGroup,true);assert.equal(v.rooms[0].meja,19);assert.equal(v.rooms[0].bus,'Bus 7');assert.equal(v.rooms[0].noRoom,true);
 const volunteer=d.asbGroups.filter(g=>g.members.some(m=>m.nama==='Ardi Maulana Ahmad'&&m.peran==='Volunteer'));assert.deepEqual(volunteer.map(g=>g.number),[13,14]);
});
test('rooming contacts are normalized and missing phone numbers never become WhatsApp links',()=>{
 const d=JSON.parse(readFileSync('public/event-data/pertamina-2026-participants.json','utf8'));const c=logic();
 assert.equal(d.rooms.filter(r=>r.kamar&&r.phone).length,261);assert.equal(d.rooms.filter(r=>r.kamar&&!r.phone).length,6);assert.ok(d.rooms.filter(r=>r.phone).every(r=>/^628[0-9]{8,12}$/.test(r.phone)));
 c.setState({q:'Nabila Dewi Puspitasari'});let r=c.renderVals().rooms[0];assert.equal(r.phone,'6285251863417');assert.equal(r.phoneHref,'https://wa.me/6285251863417');assert.equal(r.hasPhone,true);assert.equal(r.noPhone,false);assert.ok(r.hasGroup);assert.match(r.groupHref,/^#kelompok-\d+$/);
 c.setState({q:'Ahmad Irsyaduddin Brillianto'});r=c.renderVals().rooms[0];assert.equal(r.phone,null);assert.equal(r.noPhone,true);assert.equal(r.phoneHref,'');assert.equal(r.groupLabel,'Tim 18');
 assert.ok(d.asbGroups.flatMap(g=>g.members).every(m=>Object.keys(m).every(k=>['nama','kampus','peran'].includes(k))));
 assert.match(html,/id="kelompok"/);assert.match(html,/Kontak peserta/);assert.match(html,/Nomor ketua belum tersedia/);
});

test('participant-to-leader action clears directory filters and opens the correct group',()=>{
 let prevented=false,scrolled=false;const card={open:false,scrollIntoView(){scrolled=true;}};
 const c=logic({requestAnimationFrame:fn=>fn(),document:{getElementById:id=>id==='kelompok-17'?card:null}});
 c.setState({q:'Nabila Dewi Puspitasari',groupQ:'Tim 1'});assert.equal(c.renderVals().groups.length,1);
 c.renderVals().rooms[0].openGroup({preventDefault(){prevented=true;}});
 assert.equal(prevented,true);assert.equal(c.state.groupQ,'');assert.equal(c.renderVals().groups.length,25);assert.equal(card.open,true);assert.equal(scrolled,true);
});
