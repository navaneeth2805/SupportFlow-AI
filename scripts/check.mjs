import {readdirSync,readFileSync} from 'node:fs';import {spawnSync} from 'node:child_process';import ts from 'typescript';let count=0;for(const dir of ['src','app','workers','scripts','public','tests'])for(const file of readdirSync(dir,{recursive:true})){if(file.endsWith('local-app.js'))continue;const f=dir+'/'+file;if(/\.(js|mjs|tsx?|cjs)$/.test(file)){
  const tree=ts.createSourceFile(f,readFileSync(f,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  function check(node){
    if(node.kind===ts.SyntaxKind.DebuggerStatement || ts.isCallExpression(node)&&node.expression.getText(tree)==='eval' || ts.isNewExpression(node)&&node.expression.getText(tree)==='Function'){
      console.error(f+': debugger and dynamic code evaluation are prohibited');process.exitCode=1;
    }
    ts.forEachChild(node,check);
  }
  check(tree);
}if(/\.(js|mjs)$/.test(file)){if(spawnSync(process.execPath,['--check',f],{stdio:'inherit'}).status)process.exit(1);count++}else if(/\.tsx?$/.test(file)){const raw=readFileSync(f,'utf8');const result=ts.transpileModule(raw,{fileName:f,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX}});if(result.diagnostics?.length){console.error(result.diagnostics);process.exit(1)}count++}}console.log('Syntax checks passed for '+count+' source files.');
