// Recompress only PNG's lossless IDAT stream; pixels, dimensions and metadata stay intact.
export async function compressSharePNG(blob,{signal}={}) {
  if(signal?.aborted)throw Error('已取消生成');
  if(blob.size<32768||blob.size>100*1024*1024||typeof CompressionStream==='undefined'||typeof DecompressionStream==='undefined')return blob;
  try {
    const data=new Uint8Array(await blob.arrayBuffer()),view=new DataView(data.buffer);
    if(data.length<33||view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a)return blob;
    const width=view.getUint32(16),height=view.getUint32(20),channels=data[25]===6?4:data[25]===2?3:0;
    if(view.getUint32(8)!==13||view.getUint32(12)!==0x49484452||data[24]!==8||!channels||data[28]!==0||!width||!height||width*height>24000000)return blob;
    const chunks=[],idat=[];let offset=8,first=-1,ended=false;
    while(offset+12<=data.length){
      const length=view.getUint32(offset),end=offset+12+length;if(end>data.length)return blob;
      const type=view.getUint32(offset+4),chunk=data.subarray(offset,end);
      if(type===0x49444154){if(ended)return blob;if(first<0)first=chunks.length;idat.push(data.subarray(offset+8,end-4));}
      else {if(first>=0)ended=true;chunks.push(chunk);}
      offset=end;
    }
    if(offset!==data.length||first<0||view.getUint32(data.length-8)!==0x49454e44)return blob;
    const expected=height*(width*channels+1);let decoded=0;
    const bound=new TransformStream({transform(chunk,controller){decoded+=chunk.length;if(decoded>expected)throw Error('PNG size mismatch');controller.enqueue(chunk);}});
    const stream=new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate')).pipeThrough(bound).pipeThrough(new CompressionStream('deflate'));
    const reader=stream.getReader(),parts=[];let size=0;
    const cancel=()=>{reader.cancel().catch(()=>{});};signal?.addEventListener('abort',cancel,{once:true});
    try {
      for(;;){if(signal?.aborted)throw Error('已取消生成');const {done,value}=await reader.read();if(done)break;parts.push(value);size+=value.length;}
    } finally {signal?.removeEventListener('abort',cancel);}
    if(signal?.aborted)throw Error('已取消生成');
    if(decoded!==expected)return blob;
    const packed=new Uint8Array(size+12),header=new DataView(packed.buffer);header.setUint32(0,size);header.setUint32(4,0x49444154);
    let at=8;for(const part of parts){packed.set(part,at);at+=part.length;}
    let crc=0xffffffff;
    for(let i=4;i<packed.length-4;i++){crc^=packed[i];for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    header.setUint32(size+8,(crc^0xffffffff)>>>0);
    chunks.splice(first,0,packed);
    const result=new Blob([data.subarray(0,8),...chunks],{type:'image/png'});
    return result.size<blob.size?result:blob;
  } catch(error) {
    if(signal?.aborted)throw Error('已取消生成');
    return blob;
  }
}
