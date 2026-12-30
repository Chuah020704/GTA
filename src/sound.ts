// Local synthesis, started only from a player gesture.
export class Sound {
  ctx?:AudioContext
  engine?:OscillatorNode
  volume?:GainNode
  enabled=false
  toggle(){
    if (!this.ctx) {
      const c=this.ctx=new AudioContext()
      const filter=c.createBiquadFilter();filter.frequency.value=225
      this.volume=c.createGain();this.volume.gain.value=0
      this.engine=c.createOscillator(); this.engine.type='sawtooth'
      this.engine.connect(filter).connect(this.volume).connect(c.destination);this.engine.start()
    }
    void this.ctx.resume();this.enabled=!this.enabled
    if (this.enabled) this.chime()
  }
  update(driving:boolean,speed:number){
    if(!this.ctx)return
    const t=this.ctx.currentTime
    this.engine!.frequency.setTargetAtTime(38+Math.abs(speed)*2.8,t,.095)
    this.volume!.gain.setTargetAtTime(this.enabled && driving?.066:0,t,.06)
  }
  chime(){
    const c=this.ctx
    if(!c || !this.enabled) return
    for(const [i,note] of [523,784,1046].entries()){
      const t=c.currentTime+i*.07, oscillator=c.createOscillator(),gain=c.createGain()
      oscillator.frequency.value=note;gain.gain.setValueAtTime(.045,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.23)
      oscillator.connect(gain).connect(c.destination);oscillator.start(t);oscillator.stop(t+.25)
    }
  }
}