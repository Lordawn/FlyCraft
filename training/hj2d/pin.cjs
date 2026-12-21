'use strict'
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto')
const pins={
 'data/connectome.bin.gz':'FBF8D440CA1207C7573E1ACDD2366F9D0BEB9B533C1710F21681264F81B1CC49',
 'data/annotations/neurons.csv.gz':'6A6B3759E635F0F35A677D169052362131EC61D95F55919298B55C43FCE4E719',
 'data/annotations/Supplemental_file1_neuron_annotations.tsv':'B214970B55D2FBE0853BBA536FDCB9E28730F4EB7AB06F600491DF795DA683CD',
 'training/config/receivers.json':'4C2D32F8F06BC8F685DFA38AB6F1D07F967F58620491C1F1698E4C29EA1D4E05'
}
module.exports=function check(root=path.resolve(__dirname,'../..')){
 for(const [file,expected] of Object.entries(pins))
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex').toUpperCase(),expected,file)
}
