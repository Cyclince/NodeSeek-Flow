export const premiumColor=(premium,neutral)=>premium>0?'#b23b49':premium<0?'#23745b':neutral;
export function drawSignature(c,brand,right,baseline,color='#64748b'){
 // Keep the footer signature quieter than the result details.
 c.save();c.font='400 20px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';c.fillStyle=color;c.textAlign='left';
 const prefix='由',caption='NodeSeek Flow 插件生成',prefixWidth=c.measureText(prefix).width,captionWidth=c.measureText(caption).width;
 const left=right-prefixWidth-38-captionWidth;
 c.fillText(prefix,left,baseline);if(brand)c.drawImage(brand,left+prefixWidth+6,baseline-21,26,26);
 c.fillText(caption,left+prefixWidth+38,baseline);c.restore();
}
