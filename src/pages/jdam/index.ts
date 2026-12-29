import { sound } from '../../ui/sound/mixer';
import { RangeSound } from '../atflir/sound';
/** Hornet JDAM TOO: cockpit workflow and explicitly scripted delivery, not weapon engineering. */
import type { PageFactory } from '../../app/page';
import { h, button, row, group, labLayout, screenBezel, cleanup, bindKeys, setText, lessonPicker, lessonHref } from '../../ui';
import { createUfc } from '../harm/ufc';
import { PodView } from '../atflir/display';
import { AtflirSession } from '../atflir/model';
import { bindKeyboardHold } from '../atflir/hold';
import { JdamSession, pressStoresOsb } from './model';
import { jdamHudView, jdamStoresView } from './ddi';
import { HornetHud } from '../../ui/displays/hornet/hud';
import { HornetStoresDdi } from '../../ui/displays/hornet/storesDdi';
import { hornetOsbAnchor } from '../../ui/displays/hornet/ddi';
import type { Osb } from '../harm/types';
import { JDAM_CAVEATS, JDAM_SOURCE, JDAM_TIMING } from '../../data/fa18cJdam';
import { JDAM_ORDER, JDAM_LESSONS, jdamKey, jdamLesson } from './lessons';
import '../atflir/style.css';
import '../harm/cockpit.css';
import './style.css';
const page: PageFactory = () => {
  const clean = cleanup();
  return { mount(ctx) {
    const id = jdamLesson(ctx.params.get('lesson')), lesson = JDAM_LESSONS[id], preview = ctx.params.has('shot');
    let session = new JdamSession(id), saved = false, waypoint: 'assigned'|'wrong' = 'assigned', follow = true;
    const sensor = new AtflirSession('track'); sensor.focused = true; sensor.fov = 2;
    const worldHost = h('div', { class: 'atflir-pod-host' }), podHost = h('div', { class: 'atflir-ddi-pod' });
    let world: PodView | null = null, pod: PodView | null = null;
    const act = (fn:()=>void) => { sound.switchClick(); fn(); update(); };
    let fuzeMenu = false;
    const master = button({label:'MASTER ARM SAFE',lamp:true,onClick:()=>act(()=>{session.masterArm=!session.masterArm;})});
    const ag = button({label:'A/G',lamp:true,onClick:()=>act(()=>{session.ag=!session.ag;})});
    const skip = button({label:'Skip warmup · training aid',onClick:()=>act(()=>session.skipWarmup())});
    const start = button({label:'Start aligned training pass',onClick:()=>act(()=>session.startRun())});
    const release = button({label:'Hold Weapon Release',keys:'R',onClick:e=>{if(e.detail===0)act(()=>{session.setRelease(true);session.step(.001);session.setRelease(false);});}});
    clean.on<PointerEvent>(release.el,'pointerdown',e=>{if(e.button!==0)return;release.el.setPointerCapture(e.pointerId);session.setRelease(true);});
    for(const ev of ['pointerup','pointercancel','lostpointercapture']) clean.on(release.el,ev,()=>session.setRelease(false));
    bindKeyboardHold(release.el,value=>session.setRelease(value),clean);
    clean.on(window,'blur',()=>session.setRelease(false));
    clean.on(document,'visibilitychange',()=>{if(document.hidden)session.setRelease(false);});
    const camera = button({label:'Camera: follow bomb',size:'s',onClick:()=>act(()=>{follow=!follow;})});
    const wpText=h('span',{class:'ui-placard'});
    const designation = button({label:'WPDSG',onClick:()=>act(()=>{session.designation=waypoint;})});
    const message=h('p',{class:'atflir-feedback',role:'status','aria-live':'polite'});
    const status=h('p',{class:'atflir-state'}), result=h('p',{class:'atflir-result'});
    const steps=lesson.steps.map(t=>h('li',null,t));
    const next=JDAM_ORDER[JDAM_ORDER.indexOf(id)+1];
    // Lessons are ?lesson= links (the page remounts on each). Next follows the same link.
    const lessonLink=(key:typeof JDAM_ORDER[number])=>lessonHref('jdam',ctx.params,{lesson:key});
    const picker=lessonPicker({id:'jdam-lesson-picker',topic:'JDAM',value:id,href:lessonLink,
      items:JDAM_ORDER.map(key=>({id:key,label:JDAM_LESSONS[key].title})),isDone:key=>ctx.app.getProgress(jdamKey(key))===true});
    clean.add(()=>picker.destroy());
    clean.add(ctx.app.subscribe((_,what)=>{if(what==='progress')picker.refresh();else if(what==='units')update();}));
    const nextButton=button({label:next?`Next: ${JDAM_LESSONS[next].title}`:'View progress',onClick:()=>ctx.navigate(next?lessonLink(next).slice(2):'progress')});
    const hudCanvas=h('canvas',{class:'harm-hud-canvas','aria-label':'JDAM HUD: manual release and range status'});
    const hud=new HornetHud(hudCanvas);clean.add(()=>hud.dispose());
    const storesCanvas = h('canvas', { class: 'harm-ddi-canvas', 'aria-label': 'Hornet JDAM stores display' });
    const stores = h('div', { class: 'hornet-stores ui-fill' }, storesCanvas);
    const storesDdi = new HornetStoresDdi(storesCanvas); clean.add(() => storesDdi.dispose());
    const osbButtons = new Map<Osb, HTMLButtonElement>();
    for (const n of [3,5,6] as Osb[]) {
      const a = hornetOsbAnchor(n,100);
      const control = h('button', { class: `hornet-osb hornet-osb--${a.side}`, type: 'button' });
      control.style.left = `${a.x}%`; control.style.top = `${a.y}%`;
      clean.on(control,'click',()=>act(()=>{fuzeMenu=pressStoresOsb(session,n as 3|5|6,fuzeMenu);}));
      osbButtons.set(n,control);stores.append(control);
    }
    const podContent=h('div',{class:'atflir-flir ui-fill'},podHost,h('div',{class:'atflir-ddi-bottom'},h('span',null,'FLIR · WPDSG')));
    const ufc=createUfc({id:'jdam-ufc',onKey:()=>{}}); clean.add(()=>ufc.dispose());
    ufc.draw({scratch:'TOO',options:[],hint:null});
    for(const b of ufc.el.querySelectorAll('button')) b.disabled=true;
    const strip=[screenBezel({label:'HUD · MANUAL',content:hudCanvas,aspect:'1'}).el,
      screenBezel({label:'LEFT DDI · STORES',content:stores,aspect:'1'}).el,
      screenBezel({label:'RIGHT DDI · FLIR',content:podContent,aspect:'1'}).el,
      h('div',{class:'ui-strip-block atflir-ufc-block'},h('div',{class:'ui-placard'},'UFC'),ufc.el,h('p',{class:'atflir-ufc-hint'},'TOO uses the current designation. No UFC coordinate entry in this lesson. PP programming is not included.'))];
    const aircraft=group({label:'Aircraft & weapon',children:[row(ag.el,master.el),skip.el],hint:'On the left DDI: select J-82 at the top, MODE on the upper left for TOO, then EFUZ and INST. Warmup is 2:30; skipping is a labelled training aid.'});
    const currentStep=h('p',{class:'jdam-current',role:'status'});
    const quick=h('div',{class:'jdam-quick'},currentStep);
    const controls=h('div',{class:'atflir-controls'},
      picker.el,
      h('section',{class:'atflir-brief'},h('div',{class:'ui-placard'},'GBU-38 · TOO'),h('h2',null,lesson.title),h('p',null,lesson.goal),h('ol',{class:'atflir-steps'},steps),result,nextButton.el),
      aircraft,
      group({label:'HSI · target designation',children:[row(button({label:'WP2 · assigned truck',onClick:()=>act(()=>{waypoint='assigned';})}).el,button({label:'WP3 · other truck',onClick:()=>act(()=>{waypoint='wrong';})}).el),row(wpText,designation.el)],hint:'Selecting a waypoint does not designate it. Press WPDSG and inspect FLIR. These are fictional training waypoints.'}),
      id !== 'setup' ? group({label:'Training pass',children:[start.el,release.el,button({label:'Reload for another pass',onClick:()=>act(()=>session.retry())}).el],hint:'R is the browser substitute for Weapon Release; RAlt+Space is also supported. Flight and range gates are scripted. Reloading is a training aid, not a cockpit control.'}) : null,
      button({label:'Restart lesson',variant:'ghost',onClick:()=>{session=new JdamSession(id);fuzeMenu=false;waypoint='assigned';saved=false;update();}}).el,
      h('details',null,h('summary',null,'Sources & training limits'),h('p',null,JDAM_SOURCE),h('ul',null,JDAM_CAVEATS.map(t=>h('li',null,t)))));
    const viewport=h('div',{class:'atflir-view'},h('div',{class:'atflir-viewhead'},h('span',null,'3D TRAINING RANGE'),camera.el),worldHost,status,message);
    const layout=labLayout({id:'jdam',class:'atflir jdam',header:{title:'JDAM',meta:'F/A-18C · GBU-38 TOO',lede:'Prepare J-82, designate the target, release on IN RNG. Follow the bomb to impact.'},viewport,console:controls,strip});
    // Move the same controls at the tablet breakpoint so their lamps and focus stay in sync.
    const tablet = window.matchMedia('(max-width: 900px)');
    const placeControls = () => {
      if (tablet.matches) { quick.append(aircraft); layout.strip.prepend(quick); }
      else { controls.querySelector('.atflir-brief')!.after(aircraft); quick.remove(); }
    };
    clean.on(tablet, 'change', placeControls);
    placeControls();
    ctx.root.append(layout.el); clean.add(()=>layout.destroy());
    try { world=new PodView(sensor,'gbu38',JDAM_TIMING.flight);worldHost.append(world.el);clean.add(()=>world?.dispose());pod=new PodView(sensor,'gbu38',JDAM_TIMING.flight);podHost.append(pod.el);clean.add(()=>pod?.dispose()); }
    catch(error){worldHost.append(h('p',{role:'alert'},'WebGL unavailable. Enable graphics acceleration for the 3D delivery.'));console.error(error);}
    if(preview){session.selectWeapon(true);session.skipWarmup();session.ag=true;session.masterArm=true;session.mode='TOO';session.efuz='INST';session.designation=ctx.params.get('shot')==='miss'?'wrong':'assigned';session.step(.01);
      if(['flight','hit','miss'].includes(ctx.params.get('shot')??'')){session.startRun();session.setRelease(true);session.step(8);session.step(ctx.params.get('shot')==='flight'?5:12);session.setRelease(false);}}
    const audio = new RangeSound();
    function update(continuous=false){
      if (!preview) audio.update(world, session.phase, session.releasedTarget === 'wrong');
      if(session.complete&&!saved&&!preview){ctx.app.setProgress(jdamKey(id),true);saved=true;}
      const target=session.designation;
      sensor.x=target==='wrong'?-140:140;sensor.y=target==='wrong'?30:-70;sensor.mode=target?'AUTO':'INR';sensor.tracked=target;sensor.designation=target?{x:sensor.x,y:sensor.y}:null;
      if(!target){sensor.fov=0;sensor.x=0;sensor.y=0;}else sensor.fov=2;
      storesDdi.draw(jdamStoresView(session,fuzeMenu));hud.draw(jdamHudView(session));
      for(const [n,b] of osbButtons){b.hidden=n!==6&&!session.selected;b.setAttribute('aria-label',n===6?'Select J-82':fuzeMenu?(n===5?'EFUZ OFF':'EFUZ INST'):(n===5?`MODE ${session.mode}`:`EFUZ ${session.efuz}`));}
      ag.setLit(session.ag);master.setLit(session.masterArm);master.setLabel(`MASTER ARM ${session.masterArm?'ARM':'SAFE'}`);
      skip.setDisabled(!session.timing);start.setDisabled(session.phase==='flight'||session.phase==='approach');camera.setLabel(follow?'Camera: follow bomb':'Camera: range');
      const spent=['flight','hit','miss'].includes(session.phase);
      const station=spent?'—':session.status, rangeCue=spent?'RELEASED':session.inRange?'IN RNG':'OUT OF RANGE';
      setText(wpText,`Selected ${waypoint==='assigned'?'WP2':'WP3'}`);setText(message,session.message);
      setText(status,`${station} · ${rangeCue} · ${target?'TGT '+(target==='assigned'?'WP2':'WP3'):'NO TGT'} · NO LASER REQUIRED`);
      const pending = session.done.indexOf(false);
      setText(currentStep, pending < 0 ? 'Lesson complete.' : `Step ${pending + 1} · ${lesson.steps[pending]}`);
      steps.forEach((el, i) => {
        if (session.done[i] && el.dataset.done === 'false' && !preview) sound.done();
        el.dataset.done = String(session.done[i]);
        el.setAttribute('aria-label', `${session.done[i]?'Complete':'Pending'}: ${lesson.steps[i]}`);
      });
      setText(result,session.complete?(preview?'Preview — progress not saved.':'Lesson complete. Progress saved.'):'Complete all three checks.');nextButton.el.hidden=!session.complete;
      for(const view of [world,pod])view?.setStoreDelivery(session);world?.setFollowBomb(follow);world?.update(sensor,false,true,preview,continuous);pod?.update(sensor,true,false,preview,continuous);}
    let frame=0,prev=performance.now();const tick=(now:number)=>{const dt=document.hidden?0:Math.min(.1,(now-prev)/1000);prev=now;if(!preview)session.step(dt);update(true);frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);clean.add(()=>cancelAnimationFrame(frame));
    const held={down:()=>session.setRelease(true),up:()=>session.setRelease(false)};
    clean.add(bindKeys({R:held,'RAlt+Space':held}));update();
  },unmount(){clean.dispose();}};
};
export default page;
