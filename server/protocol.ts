export type Point = {x:number;y:number;rotation?:number};
export type Command = {type:'move';seq:number;dx:number;dy:number;sprint:boolean}
  | {type:'action';seq:number;i:number;action:string;key?:string;point?:Point}
  | {type:'chat';seq:number;text:string};
export type Peer = {id:string;name:string;pos:number;x:number;y:number};
export interface Bindings { ASSETS: Fetcher; VALLEY: DurableObjectNamespace; CROWNS: DurableObjectNamespace }
