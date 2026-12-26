import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {builtInRecipes,freshEdit,presets,scaleRecipe,type Recipe} from '../src/editor/model';
import {galleryItems,isFavoriteItem,recipeShelf,visibleItems,type PresetItem} from '../src/presets/preset-lists';

const recipe=(id:string,extra:Partial<Recipe>={}):Recipe=>({id,name:'Preset '+id,description:'Personal',edit:{...freshEdit(),exposure:40,contrast:-20},...extra});

/** The lists as the views built them before they were shared and kept between renders. */
const plainItems=(recipes:Recipe[]):PresetItem[]=>[
 ...presets.map(preset=>({...preset,edit:{...freshEdit(),filter:preset.id,intensity:100}})),
 ...[...recipes.map(item=>({recipe:item,category:'Mis presets'})),...builtInRecipes.map(item=>({recipe:item,category:'Granea'}))].map(({recipe:item,category})=>({
  id:'recipe:'+item.id,name:item.name,category,recipe:item,edit:scaleRecipe(item.edit,item.strength??100),
 })),
];
const plainVisible=(items:PresetItem[],category:string,ids?:string[])=>items.filter(item=>category==='Favoritos'?!!item.recipe?.favorite||!!ids?.includes(item.id):category==='Todos'||item.category===category||item.id==='Original');
function plainShelf(recipes:Recipe[],tab:string,category:string){
 const displayed=tab==='Descubrir'?builtInRecipes:tab==='Favoritos'?recipes.filter(item=>item.favorite):recipes;
 return {categories:['Todos',...new Set(displayed.flatMap(item=>item.category?[item.category]:[]))],items:displayed.filter(item=>category==='Todos'||item.category===category)};
}

const recipes=[recipe('a',{strength:50,category:'Retrato'}),recipe('b',{favorite:true,category:'Calle'}),recipe('c',{strength:0}),recipe('d',{category:'Retrato',favorite:true})];

test('the gallery lists the same items, in the same order, as before they were kept',()=>{
 assert.deepEqual(galleryItems(recipes),plainItems(recipes));
 assert.deepEqual(galleryItems([]),plainItems([]));
});

test('every category and the favorites show the same presets as before',()=>{
 const items=galleryItems(recipes),ids=['Original',items[3].id,'recipe:a'];
 for(const category of ['Todos','Favoritos','Mis presets','Granea',...new Set(presets.map(preset=>preset.category))])
  for(const marked of [undefined,[],ids])
   assert.deepEqual(visibleItems(items,category,marked).map(item=>item.id),plainVisible(items,category,marked).map(item=>item.id),category);
 assert.equal(isFavoriteItem(items[3],ids),true);
 assert.equal(isFavoriteItem(items[4],ids),false);
});

test('replacing one recipe rebuilds only its item',()=>{
 const before=galleryItems(recipes);
 const again=galleryItems([...recipes]);
 before.forEach((item,index)=>assert.equal(again[index],item));

 const changed=recipes.map(item=>item.id==='b'?{...item,favorite:false}:item);
 const after=galleryItems(changed);
 const moved=after.flatMap((item,index)=>item===before[index]?[]:[item.id]);
 assert.deepEqual(moved,['recipe:b']);
 assert.equal(after.find(item=>item.id==='recipe:b')?.recipe?.favorite,false);
 assert.deepEqual(after,plainItems(changed));
});

test('a new strength, name or edit reaches the item',()=>{
 const first=recipe('s',{strength:50});
 assert.equal(galleryItems([first]).find(item=>item.recipe===first)?.edit.exposure,20);
 const stronger={...first,strength:100,name:'Otro'};
 const item=galleryItems([stronger]).find(entry=>entry.recipe===stronger);
 assert.equal(item?.edit.exposure,40);
 assert.equal(item?.name,'Otro');

 // Recipes are replaced, but one changed in place must not show stale values either.
 const same=recipe('m',{strength:50});
 galleryItems([same]);
 same.strength=25;same.name='Renombrado';
 const fresh=galleryItems([same]).find(entry=>entry.recipe===same);
 assert.equal(fresh?.edit.exposure,10);
 assert.equal(fresh?.name,'Renombrado');
});

test('removed and added recipes keep the order of the list',()=>{
 const next=[recipe('z'),...recipes.filter(item=>item.id!=='a')];
 assert.deepEqual(galleryItems(next).map(item=>item.id),plainItems(next).map(item=>item.id));
});

test('the preset library shows the same presets and categories in every tab',()=>{
 for(const tab of ['Mis presets','Favoritos','Descubrir'])
  for(const category of ['Todos','Retrato','Calle','Ninguna',...new Set(builtInRecipes.flatMap(item=>item.category?[item.category]:[]))])
   for(const list of [recipes,[]])
    assert.deepEqual(recipeShelf(list,tab,category),plainShelf(list,tab,category),tab+' '+category);
 assert.equal(recipeShelf(recipes,'Mis presets','Todos').items,recipes);
});
