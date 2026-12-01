import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cardRank } from './rules.js';

const HEEL=.88, GOLD=0xd29a57, INK=0x2e1a29;
const suits=['♠','♥','♣','♦'];
const felt=new T.MeshStandardMaterial({color:0x185746,roughness:.91});
const brass=new T.MeshStandardMaterial({color:GOLD,metalness:.6,roughness:.43});
const wood=new T.MeshStandardMaterial({color:0x462532,roughness:.73});
const cream=new T.MeshStandardMaterial({color:0xffe5ab,roughness:.56});
const burgundy=new T.MeshStandardMaterial({color:0x753643,roughness:.56});
const cloth=new T.MeshStandardMaterial({color:0x32233f,roughness:.81});
const quartz=new T.MeshStandardMaterial({color:0xb76d7b,roughness:.86});
const jade=new T.MeshStandardMaterial({color:0x90be9f,roughness:.51});
const ink=new T.MeshStandardMaterial({color:INK,roughness:.63});
const stipple=new T.MeshBasicMaterial({color:0xd9ac68});
const softJest=new T.MeshStandardMaterial({color:0x814667,roughness:.61});
const unit=new T.BoxGeometry(1,1,1);
const baseHex=new T.CylinderGeometry(.5,.5,1,6);
const baseRound=new T.CylinderGeometry(.5,.5,1,24);
const smoothOrb=new T.SphereGeometry(.5,24,12);
const ringBase = new T.TorusGeometry(.5,.022,7,48);
const spinGeometry=new T.CapsuleGeometry(.5,.65,6,18);

function model(parent, geometry, material, [x,y,z], scale){
  const item=new T.Mesh(geometry,material);
  item.position.set(x,y,z);
  if(scale)item.scale.set(...scale);
  parent.add(item);
  return item;
}

function surface(draw){
  const cv=document.createElement('canvas');
  cv.width=256;cv.height=352;
  const ctx=cv.getContext('2d');
  draw(ctx);
  const map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map,side:T.FrontSide});
  return material;
}

function cardTexture(card){
  return surface(ctx=>{
    const hue=card&&(card.suit===1||card.suit===3)?'#9d3447':'#2c2530';
    ctx.fillStyle=card?'#fff1d2':'#783e52';ctx.fillRect(0,0,256,352);
    ctx.strokeStyle=card?'#c8a476':'#e0bb83';ctx.lineWidth=6;ctx.strokeRect(14,14,228,324);
    ctx.strokeStyle=card?'#a18f66':'#c89572';ctx.lineWidth=2;ctx.strokeRect(23,23,210,306);
    if(card){
      ctx.fillStyle=hue;ctx.font='bold 44px Georgia';ctx.textAlign='left';
      ctx.fillText(cardRank(card.rank),31,65);
      ctx.textAlign='center';ctx.font='100px Georgia';ctx.fillText(suits[card.suit],127,204);
      ctx.translate(256,352);ctx.rotate(Math.PI);ctx.textAlign='left';ctx.font='bold 44px Georgia';ctx.fillText(cardRank(card.rank),31,65);
      return;
    }
    ctx.translate(128,176); ctx.rotate(Math.PI/4);ctx.fillStyle='#e2b873';ctx.fillRect(-42,-42,84,84);
    ctx.strokeStyle='#773e51';ctx.strokeRect(-32,-32,64,64);
    ctx.fillStyle='#722c48';ctx.fillRect(-17,-17,34,34);
  });
}

export class Table {
  constructor(canvas, action){
    this.canvas=canvas;this.action=action;
    this.scene=new T.Scene();
    this.scene.background=new T.Color(0x30202c);
    this.scene.fog=new T.FogExp2(0x392432,.047);
    this.camera=new T.PerspectiveCamera(47,1,.1,42);
    this.renderer=new T.WebGLRenderer({canvas,antialias:true});
    this.renderer.setPixelRatio(Math.min(1.75,devicePixelRatio));
    this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.25;
    this.ray=new T.Raycaster();
    this.pointer=new T.Vector2();
    this.field=new T.Group();this.scene.add(this.field);
    this.props=new Map();
    this.animations=[];
    this.textures=new Map();
    this.reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.location=new T.Vector3();
    this.scene.add(new T.HemisphereLight(0xf6d5cf,0x51375b,2.5));
    const sun=new T.DirectionalLight(0xffcf92,3.1);
    sun.position.set(-3,7,3);this.scene.add(sun);
    const rim=new T.PointLight(0x84c6b3,27,10);
    rim.position.set(3,3,-2.6);this.scene.add(rim);

    this.decor();
    this.dealer=new T.Group();
    this.dealer.position.set(0,0,-2.5);
    this.scene.add(this.dealer);
    const stand=new T.Group();
    model(stand,baseRound,brass,[0,1.78,0],[.9,1.37,.8]);
    model(stand,baseRound,wood,[0,2.35,0],[.82,.55,.7]);
    for(const side of [-1,1])model(stand,smoothOrb,cream,[.18*side,2.36,.34],[.17,.12,.075]);
    this.dealer.add(stand);
    new GLTFLoader().load('/dealer.glb',gltf=>{
      const model=gltf.scene;
      const wrapper=new T.Group();
      const dealerYaw=-Math.PI/2;
      wrapper.rotation.y=dealerYaw;
      wrapper.add(model);
      this.dealer.add(wrapper);
      const bounds=new T.Box3().setFromObject(wrapper);
      const dim=bounds.getSize(new T.Vector3());
      wrapper.scale.setScalar(3.45/Math.max(.1,dim.y));
      this.dealer.updateMatrixWorld(true);
      const fitted=new T.Box3().setFromObject(wrapper),center=fitted.getCenter(new T.Vector3());
      wrapper.position.set(-center.x,-fitted.min.y-.25,-(center.z+2.5));
      if(gltf.animations.length){
        this.mixer=new T.AnimationMixer(model);
        this.mixer.clipAction(gltf.animations[0]).play();
      }
      this.dealer.remove(stand);
      canvas.dataset.dealer='loaded';
    });

    new ResizeObserver(()=>this.resize()).observe(canvas);
    canvas.addEventListener('pointermove',event=>{
      if(event.pointerType==='mouse')this.hover=this.hit(event);
    });
    canvas.addEventListener('pointerleave',()=>{this.hover=null;});
    canvas.addEventListener('pointerdown',event=>{
      if(!event.isPrimary)return;
      const prop=this.hit(event);
      if(!prop)return;
      canvas.setPointerCapture(event.pointerId);
      this.down={prop,id:event.pointerId,x:event.clientX,y:event.clientY};
    });
    canvas.addEventListener('pointerup',event=>{
      const down=this.down;this.down=null;
      if(!down||down.id!==event.pointerId)return;
      const motion=Math.hypot(event.clientX-down.x,event.clientY-down.y);
      if(this.hit(event)===down.prop||motion>16)this.action(down.prop,{motion});
    });
    canvas.addEventListener('pointercancel',()=>{this.down=null;});
    canvas.addEventListener('pointermove',event=>{
      canvas.style.cursor=this.hit(event)?'pointer':'default';
    });
  }

  resize(){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h)return;
    const aspect=w/h;
    this.renderer.setSize(w,h,false);
    this.camera.aspect=aspect;
    this.camera.fov=aspect<.8?65:aspect<1.25?52:43;
    const z=aspect<.8?6.6:6.4;
    this.camera.position.set(0,4.4,z);
    this.camera.lookAt(0,1.05,.24);
    this.camera.updateProjectionMatrix();
  }

  decor(){
    model(this.scene,unit,wood,[0,-.22,.4],[21,.25,21]);
    model(this.scene,baseRound,brass,[0,.49,.1],[2.2,.86,1.7]);
    const lip=model(this.scene,baseRound,brass,[0,.76,.1],[8.4,.24,5.2]);
    lip.rotation.y=.07;
    const cloth=model(this.scene,baseRound,felt,[0,.866,.1],[8.26,.085,5.04]);
    cloth.rotation.y=.07;
    for(const size of [1,1.16]){
      const edge=model(this.scene,ringBase,stipple,[0,.921,.18],[5.63*size,3.48*size,.45]);
      edge.rotation.x=-Math.PI/2;
    }
    const wine=new T.MeshStandardMaterial({color:0x593548,roughness:.92});
    const alternate=new T.MeshStandardMaterial({color:0x432637,roughness:.86});
    for(let i=-12;i<=12;i++){
      const fold=model(this.scene,baseRound,i%2?wine:alternate,[i*.48,2.3,-5.8],[.69,5.4,.49]);
      fold.rotation.z=(i%2?.018:-.018);
    }
    model(this.scene,unit,brass,[0,2.96,-5.4],[11.4,.095,.17]);
    for(const x of [-3.8,-1.64,1.64,3.8]){
      const pillar=model(this.scene,baseHex,wood,[x,1.27,-4.1],[.82,3.25,.82]);
      pillar.rotation.y=.31;
      model(this.scene,baseRound,brass,[x,2.91,-4.1],[.75,.1,.69]);
    }
  }

  hit(event){
    const box=this.canvas.getBoundingClientRect();
    this.pointer.set((event.clientX-box.left)*2/box.width-1,1-(event.clientY-box.top)*2/box.height);
    this.ray.setFromCamera(this.pointer,this.camera);
    for(const found of this.ray.intersectObjects(this.field.children,true)){
      let group=found.object;
      while(group&&!group.userData.action)group=group.parent;
      if(group&&this.props.has(group.userData.action))return group.userData.action;
    }
    return null;
  }

  clear(){
    this.animations=[];
    this.hover=null;
    for(const field of this.field.children)field.traverse(item=>{
      if(item.userData.ownGeometry)item.geometry.dispose();
    });
    this.field.clear();this.props.clear();
  }

  prop(action,x,z){
    const group=new T.Group();
    group.position.set(x,HEEL+.03,z);
    if(action){ group.userData.action=action;this.props.set(action,group); }
    this.field.add(group);
    return group;
  }

  position(action){
    const group=this.props.get(action);
    if(!group)return null;
    this.location.copy(group.position);
    this.location.z+=.43;
    this.location.project(this.camera);
    return {x:(this.location.x+1)*.5,y:(1-this.location.y)*.5};
  }

  animate(seconds,draw,finished){
    this.animations.push({ elapsed:0,seconds,draw,finished });
  }

  frame(dt){
    if(this.animations.length){
      const entries=this.animations;
      this.animations=[];
      for(const animation of entries){
        animation.elapsed+=dt;
        const p=Math.min(1,animation.elapsed/animation.seconds);
        animation.draw(p);
        if(p<1)this.animations.push(animation);
        else animation.finished?.();
      }
    }
    this.canvas.style.cursor=this.hover?'pointer':'';
    if(!this.reducedMotion)for(const [action,prop] of this.props){
      const size=this.down?.prop===action ? .94 : this.hover===action ? 1.06 : 1;
      prop.scale.setScalar(T.MathUtils.damp(prop.scale.x,size,15,dt));
    }
    this.mixer?.update(dt);
    this.renderer.render(this.scene,this.camera);
  }

  card(card,x,z,face=false,parent=null){
    const group=parent??this.prop(null,x,z);
    const token=new T.Group();group.add(token);
    model(token,unit,cream,[0,.036,0],[.584,.052,.805]);
    const faces=[[card,true,.067],[null,false,.008]];
    for(const [item,top,y] of faces){
      const id=item?item.rank+'-'+item.suit:'back';
      if(!this.textures.has(id))this.textures.set(id,cardTexture(item));
      const graphic=model(token,new T.PlaneGeometry(.562,.786),this.textures.get(id),[0,y,0]);
      graphic.rotation.x=top?-Math.PI/2:Math.PI/2;
      graphic.userData.ownGeometry=true;
    }
    if(face&&card)token.rotation.x=-.16;
    if(!face){token.rotation.z=Math.PI;token.position.y=.073;}
    return token;
  }

  blackjack(state, animation){
    this.clear();
    const newCards=[];
    const show=(cards,z,reveal,side)=>cards.forEach((card,i)=>{
      const token=this.card(card,(i-(cards.length-1)/2)*.65,z,reveal||i===0);
      if(animation==='hit'&&side==='player'&&i===cards.length-1){
        newCards.push({token,i,flip:false,x:-1.66-token.parent.position.x,z:1.21-z});
      }else if(animation==='stand'&&side==='dealer'&&i>0){
        newCards.push({token,i,flip:true,x:0,z:0});
      }
    });
    show(state.rival,-.58,state.revealed,'dealer');
    show(state.player,.47,true,'player');
    if(newCards.length&&!this.reducedMotion){
      const draw=(time)=>{
        for(const {token,i,flip,x,z} of newCards){
          const t=T.MathUtils.clamp((time-(flip?(i-1)*.075:0))/(flip?.29:.43),0,1);
          const ease=1-(1-t)**3;
          const arc=Math.sin(t*Math.PI);
          token.position.set(x*(1-ease),flip?arc*.36+(1-ease)*.073:arc*.62,z*(1-ease));
          token.rotation.z=flip?Math.PI*(1-ease):0;
          token.rotation.y=flip?0:(1-ease)*.52;
          token.rotation.x=-.16+(flip?-.15:.28)*arc;
        }
      };
      const duration=animation==='stand'?.29+Math.max(0,state.rival.length-2)*.075:.43;
      draw(0);
      this.animate(duration,t=>draw(t*duration));
    }
    if(state.revealed)return;
    const deck=this.prop('hit',-1.66,1.21);
    for(let i=0;i<4;i++){
      const layer=new T.Group();layer.position.y=i*.04;deck.add(layer);this.card(null,0,0,false,layer);
    }
    const bell=this.prop('stand',1.66,1.21);
    model(bell,baseRound,wood,[0,.055,0],[.72,.11,.72]);
    model(bell,smoothOrb,brass,[0,.21,0],[.55,.42,.55]);
    model(bell,baseRound,brass,[0,.45,0],[.116,.14,.116]);
  }

  throwPiece(kind,group){
    model(group,baseRound,wood,[0,.047,0],[.92,.09,.87]);
    const material=kind==='rock'?quartz:kind==='paper'?cream:jade;
    const joint=new T.Group();joint.position.set(0,.19,0);joint.rotation.x=-.22;group.add(joint);
    model(joint,smoothOrb,material,[0,.20,0],[.54,.39,.41]);
    model(joint,baseHex,brass,[0,.015,0],[.36,.14,.36]);
    for(let i=0;i<4;i++){
      const extended=kind==='paper'||(kind==='scissors'&&i>=2);
      const digit=model(joint,spinGeometry,material,[(i-1.5)*.125,extended?.49:.28,extended?-.016:.20],[.105,extended?.26:.116,.10]);
      digit.rotation.z=kind==='scissors'&&extended?(i===2?.20:-.27):(i-1.5)*-.12;
      digit.rotation.x=extended?-.12:1.03;
    }
    model(joint,spinGeometry,material,[-.25,.18,.09],[.12,.19,.135]).rotation.z=.71;

  }

  rps(state){
    this.clear();
    if(state.revealed){
      const player=this.prop(null,-.82,.35),rival=this.prop(null,.82,-.31);
      this.throwPiece(state.choice,player);
      this.throwPiece(state.rival,rival);
      this.animate(.39,t=>{
        const bounce=.91+Math.sin(Math.PI*t)*.37;
        player.position.set(-1.45+.63*t,bounce,1.12-.77*t);
        rival.position.set(1.45-.63*t,bounce,-.96+.65*t);
        player.rotation.y=.54*(1-t);rival.rotation.y=-.48*(1-t);
      });
      return;
    }
    ['rock','paper','scissors'].forEach((piece,i)=>this.throwPiece(piece,this.prop(piece,(i-1)*1.31,.87)));
    model(this.prop(null,0,-.65),baseHex,burgundy,[0,.28,0],[1.03,.58,.8]);
  }

  diceCup(){
    this.clear();
    const cup=this.prop('roll',0,.8);
    model(cup,baseHex,softJest,[0,.43,0],[.88,.83,.83]).rotation.z=-.12;
    model(cup,baseHex,brass,[.05,.85,0],[.9,.11,.85]).rotation.z=-.12;
    model(cup,baseHex,wood,[.055,.91,0],[.72,.035,.69]).rotation.z=-.12;
    return cup;
  }

  die(point,position){
    const cube=this.prop(null,position,0);
    model(cube,unit,point===0?cream:burgundy,[0,.39,0],[.72,.72,.72]);
    const positions=[
      [[0,0]], [[-.18,-.18],[.18,.18]], [[-.18,-.18],[0,0],[.18,.18]],
      [[-.18,-.18],[.18,-.18],[-.18,.18],[.18,.18]],
      [[-.18,-.18],[.18,-.18],[0,0],[-.18,.18],[.18,.18]],
      [[-.18,-.21],[.18,-.21],[-.18,0],[.18,0],[-.18,.21],[.18,.21]],
    ];
    const dirs=[[-Math.PI/2,0,0],[0,Math.PI,0],[0,Math.PI/2,0],[0,-Math.PI/2,0],[0,0,0],[Math.PI/2,0,0]];
    for(let i=0;i<6;i++){
      const plane=new T.Group();
      plane.position.y=.39;plane.rotation.set(...dirs[i]);
      cube.add(plane);
      for(const [x,y] of positions[i]) model(plane,smoothOrb,point===0?ink:cream,[x,y,.363],[.084,.084,.026]);
    }
    return {cube,dirs};
  }

  roll(state,motion,finished){
    this.clear();
    const time=motion>14?.84:.74;
    const tray=this.prop(null,0,.22);
    model(tray,unit,cloth,[0,.022,0],[2.78,.043,1.43]);
    for(const x of [-1.41,1.41])model(tray,unit,brass,[x,.07,0],[.10,.13,1.56]);
    for(const z of [-.76,.76])model(tray,unit,brass,[0,.07,z],[2.85,.13,.10]);
    const dice=[this.die(0,-.79),this.die(1,.79)];
    const pips=[state.player,state.rival];
    const targets=dice.map(({dirs},i)=>{
      const point=new T.Quaternion().setFromEuler(new T.Euler(...dirs[pips[i]-1]));
      const faceUp=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
      return faceUp.multiply(point.invert());
    });
    this.animate(time,t=>{
      for(let i=0;i<2;i++){
        const {cube}=dice[i];
        cube.position.z=.92-1.05*t;
        cube.position.y=.92+Math.abs(Math.sin(t*Math.PI*2.7))*1.04*(1-t);
        if(t<.78) cube.rotation.set(t*9.5*(i?1:-1),t*7,t*10);
        else cube.quaternion.slerp(targets[i],Math.min(1,(t-.78)*11));
      }
    },finished);
  }

  sticks(state){
    this.clear();
    const metal=[brass,burgundy,jade,softJest,cream];
    if(!state.revealed){
      state.sticks.forEach((_,i)=>{
        const slot=this.prop('stick:'+i,(i-2)*.83,.65);
        model(slot,unit,cloth,[0,.078,0],[.45,.15,1.05]);
        model(slot,baseHex,metal[i],[0,.12,.39],[.26,.19,.24]);
      });
      return;
    }
    const pair=[state.sticks[state.choice],state.rival];
    pair.forEach((length,i)=>{
      const group=this.prop(null,i===0?-.58:.58,.16);
      const pole=model(group,spinGeometry,i===0?cream:brass,[0,.16,0],[.13,.5+length*.185,.13]);
      pole.rotation.x=Math.PI/2;
      model(group,baseHex,i===0?jade:burgundy,[0,.17,.69],[.25,.12,.25]);
      this.animate(.36,t=>{
        group.position.z=.16+(1-t)*(i===0?.92:-.9);
        group.position.y=.91+Math.sin(Math.PI*t)*.16;
      });
    });
  }

  jester(){
    this.clear();
    const pawn=this.prop(null,0,.62);
    model(pawn,baseHex,brass,[0,.105,0],[.52,.21,.52]);
    model(pawn,smoothOrb,cream,[0,.39,0],[.39,.44,.39]);
    for(const side of [-1,1]){
      const spike=model(pawn,baseHex,burgundy,[side*.145,.56,0],[.15,.35,.16]);
      spike.rotation.z=-side*.47;
      model(pawn,smoothOrb,brass,[side*.23,.72,0],[.14,.14,.14]);
    }
    const covers=Array.from({length:3},(_,i)=>{
      const cup=this.prop(null,(i-1)*1.24,.62);
      const back=this.card(null,0,0,false,cup);
      back.scale.set(1.65,1.25,1.48);
      return cup;
    });
    return {pawn,covers};
  }

  jesterMix(pieces,state,finished){
    const {pawn,covers}=pieces;
    const slots=[...covers];
    pawn.position.x=(state.initial-1)*1.24;
    slots[state.initial].position.y=1.78;
    const sequence=(index)=>{
      if(index>=state.swaps.length){
        slots.forEach((cover,i)=>{
          cover.userData.action='jester:'+i;
          this.props.set(cover.userData.action,cover);
        });
        finished();
        return;
      }
      const [a,b]=state.swaps[index], first=slots[a],second=slots[b],from=first.position.x,to=second.position.x;
      this.animate(.26,t=>{
        first.position.x=from+(to-from)*t;
        second.position.x=to+(from-to)*t;
        const bend=Math.sin(t*Math.PI)*.39;
        first.position.z=.62+bend;second.position.z=.62-bend;
      },()=>{
        [slots[a],slots[b]]=[second,first];
        sequence(index+1);
      });
    };
    this.animate(.67,p=>{
      if(p>.63)slots[state.initial].position.y=1.78-(p-.63)/.37*.87;
      pawn.visible=p<.84;
    },()=>sequence(0));
    return slots;
  }

  jesterReveal(pieces,state){
    pieces.pawn.visible=true;
    pieces.pawn.position.x=(state.target-1)*1.24;
    const cover=pieces.slots[state.target];
    this.props.clear();
    this.animate(.28,t=>{ cover.position.y=.91+t*.67;cover.rotation.x=-2.4*t; });
  }
}
