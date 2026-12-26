import {builtInRecipes,freshEdit,presets,scaleRecipe,type Edit,type Recipe} from '../editor/model';

export type PresetItem={id:string;name:string;category:string;edit:Edit;recipe?:Recipe};

const stockItems:PresetItem[]=presets.map(preset=>({...preset,edit:{...freshEdit(),filter:preset.id,intensity:100}}));

const recipeItem=(recipe:Recipe,category:string):PresetItem=>({
 id:'recipe:'+recipe.id,name:recipe.name,category,recipe,edit:scaleRecipe(recipe.edit,recipe.strength??100),
});

// Entries leave with their recipe, so the table never outgrows the recipes still in memory.
const ownItems=new WeakMap<Recipe,{item:PresetItem;edit:Edit;strength:number|undefined}>();
let granea:PresetItem[]|undefined;

function ownItem(recipe:Recipe){
 const known=ownItems.get(recipe);
 // The fields an item is made from are compared too, in case a recipe was ever changed in place.
 if(known&&known.edit===recipe.edit&&known.strength===recipe.strength&&known.item.id==='recipe:'+recipe.id&&known.item.name===recipe.name)return known.item;
 const item=recipeItem(recipe,'Mis presets');
 ownItems.set(recipe,{item,edit:recipe.edit,strength:recipe.strength});
 return item;
}

/**
 * Everything the gallery of the editor can show, in its order: stock filters, then the presets of the user, then the ones of Granea.
 * A recipe keeps its item for as long as it is the same object, so a sample redraws only when its own recipe was replaced.
 */
export function galleryItems(recipes:readonly Recipe[]):PresetItem[]{
 granea??=builtInRecipes.map(recipe=>recipeItem(recipe,'Granea'));
 return [...stockItems,...recipes.map(ownItem),...granea];
}

export const isFavoriteItem=(item:PresetItem,ids:readonly string[]|undefined)=>!!item.recipe?.favorite||!!ids?.includes(item.id);

export function visibleItems(items:readonly PresetItem[],category:string,ids:readonly string[]|undefined):PresetItem[]{
 if(category==='Favoritos')return items.filter(item=>isFavoriteItem(item,ids));
 return items.filter(item=>category==='Todos'||item.category===category||item.id==='Original');
}

/** The presets and category chips of one tab of the preset library. */
export function recipeShelf(recipes:readonly Recipe[],tab:string,category:string):{categories:string[];items:readonly Recipe[]}{
 const displayed=tab==='Descubrir'?builtInRecipes:tab==='Favoritos'?recipes.filter(recipe=>recipe.favorite):recipes;
 const categories=['Todos',...new Set(displayed.flatMap(recipe=>recipe.category?[recipe.category]:[]))];
 return {categories,items:category==='Todos'?displayed:displayed.filter(recipe=>recipe.category===category)};
}
