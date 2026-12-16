export class Music {
  constructor(){this.ctx=null;this.on=false;this.timer=null;this.step=0;}
  async start(){
    if(!this.ctx){
      const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)return false;
      this.ctx=new AudioContext();this.master=this.ctx.createGain();this.master.gain.value=0;this.master.connect(this.ctx.destination);
      const length=this.ctx.sampleRate*3.5,impulse=this.ctx.createBuffer(2,length,this.ctx.sampleRate);
      for(let c=0;c<2;c++){const a=impulse.getChannelData(c);for(let i=0;i<length;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/length,3);}
      this.reverb=this.ctx.createConvolver();this.reverb.buffer=impulse;this.wet=this.ctx.createGain();this.wet.gain.value=.34;this.reverb.connect(this.wet);this.wet.connect(this.master);
      this.ambient();
    }
    await this.ctx.resume();this.on=true;this.master.gain.setTargetAtTime(.55,this.ctx.currentTime,.5);if(!this.timer){this.tick();this.timer=setInterval(()=>this.tick(),2400);}return true;
  }
  stop(){this.on=false;if(this.ctx)this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.25);clearInterval(this.timer);this.timer=null;}
  tone(freq,duration=3,vol=.15,delay=0,type='sine'){
    if(!this.ctx||!this.on)return;const now=this.ctx.currentTime+delay,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(vol,now+.035);g.gain.exponentialRampToValueAtTime(.0001,now+duration);o.connect(g);g.connect(this.master);g.connect(this.reverb);o.start(now);o.stop(now+duration+.1);
    if(type==='sine'&&freq>200){const overtone=this.ctx.createOscillator(),v=this.ctx.createGain();overtone.frequency.value=freq*2.002;v.gain.setValueAtTime(vol*.13,now);v.gain.exponentialRampToValueAtTime(.0001,now+duration*.45);overtone.connect(v);v.connect(this.reverb);overtone.start(now);overtone.stop(now+duration);}
  }
  tick(){const melody=[329.63,392,440,523.25,392,293.66,329.63,261.63,392,440,329.63,293.66];this.tone(melody[this.step%melody.length],5,.06);if(this.step%3===0){this.tone([130.81,146.83,174.61,130.81][Math.floor(this.step/3)%4],7,.035);this.tone(196,7,.022,.4);}if(this.step%2)this.tone(melody[(this.step+4)%melody.length]*2,3,.018,1.2);this.step++;}
  ambient(){const buffer=this.ctx.createBuffer(1,this.ctx.sampleRate*5,this.ctx.sampleRate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+Math.random()*.04-.02)/1.02;data[i]=last;}const source=this.ctx.createBufferSource();source.buffer=buffer;source.loop=true;const filter=this.ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=680;const gain=this.ctx.createGain();gain.gain.value=.1;source.connect(filter);filter.connect(gain);gain.connect(this.master);source.start();}
  kindle(freq){this.tone(freq,3,.18);this.tone(freq*1.5,2,.05,.12);this.tone(freq*2,2,.035,.25);}
  wind(){if(!this.ctx||!this.on)return;const b=this.ctx.createBuffer(1,this.ctx.sampleRate*1.2,this.ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.sin(i/d.length*Math.PI);const s=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain();s.buffer=b;f.type='bandpass';f.frequency.value=800;f.Q.value=.8;g.gain.value=.055;s.connect(f);f.connect(g);g.connect(this.reverb);g.connect(this.master);s.start();}
  success(){[261.63,329.63,392,523.25,659.25].forEach((f,i)=>this.tone(f,5,.1,i*.22));}
  chime(){[523.25,659.25,783.99].forEach((f,i)=>this.tone(f,3,.06,i*.13));}
}
