// Dinners made from things on the shelves. `have` marks what most kitchens already hold,
// so it starts unticked when someone adds a recipe to their basket.
export const recipes = [
  {
    slug: 'chickpea-tomato-stew', name: 'Chickpea and tomato stew', minutes: 35, serves: 4, picture: 'chopped-tomatoes', tint: '#F9CEC4',
    intro: 'One pan, mostly cans, better the next day.',
    items: [
      { slug: 'chopped-tomatoes', qty: 2, use: '2 cans' },
      { slug: 'chickpeas', qty: 2, use: '2 cans, with their liquid' },
      { slug: 'red-onions', qty: 1, use: '2, sliced' },
      { slug: 'garlic', qty: 1, use: '4 cloves' },
      { slug: 'sourdough', qty: 1, use: 'to mop up with' },
      { slug: 'olive-oil', qty: 1, use: '4 tablespoons', have: true },
      { slug: 'sea-salt', qty: 1, use: 'a good pinch', have: true },
    ],
    steps: [
      'Cook the onions in the oil with the salt over a medium heat for 12 minutes, until soft and starting to brown.',
      'Add the garlic, sliced, and give it one minute.',
      'Tip in the tomatoes and the chickpeas with their liquid. Simmer for 20 minutes, until it no longer looks watery.',
      'Taste for salt. Eat with toasted sourdough and more oil on top.',
    ],
  },
  {
    slug: 'spaghetti-burst-tomatoes', name: 'Spaghetti with burst tomatoes', minutes: 20, serves: 2, picture: 'vine-tomatoes', tint: '#D5E8C0',
    intro: 'The sauce makes itself while the water boils.',
    items: [
      { slug: 'spaghetti', qty: 1, use: '7 oz, about half a pack' },
      { slug: 'vine-tomatoes', qty: 1, use: 'all of them, quartered' },
      { slug: 'garlic', qty: 1, use: '3 cloves, sliced' },
      { slug: 'salted-butter', qty: 1, use: '1 tablespoon, to finish' },
      { slug: 'olive-oil', qty: 1, use: '3 tablespoons', have: true },
      { slug: 'sea-salt', qty: 1, use: 'for the water and the sauce', have: true },
    ],
    steps: [
      'Get a big pan of salted water boiling.',
      'Warm the oil and garlic in a wide pan. When it smells good, add the tomatoes and turn the heat up. Leave them until they collapse.',
      'Cook the spaghetti one minute less than the pack says. Keep a mug of the water.',
      'Toss the pasta in the tomatoes with the butter and a splash of the water until it turns glossy.',
    ],
  },
  {
    slug: 'mushrooms-on-toast', name: 'Mushrooms on toast', minutes: 15, serves: 2, picture: 'mushrooms', tint: '#F7D8B8',
    intro: 'Fast enough for lunch, good enough for dinner.',
    items: [
      { slug: 'mushrooms', qty: 2, use: '2 boxes, thickly sliced' },
      { slug: 'sourdough', qty: 1, use: '4 slices' },
      { slug: 'salted-butter', qty: 1, use: '2 tablespoons' },
      { slug: 'garlic', qty: 1, use: '2 cloves, chopped' },
      { slug: 'lemons', qty: 1, use: 'half of one' },
      { slug: 'olive-oil', qty: 1, use: '1 tablespoon', have: true },
    ],
    steps: [
      'Get a wide pan properly hot with the oil. Add the mushrooms and do not touch them for four minutes.',
      'Turn them, cook three minutes more, then add the butter and garlic.',
      'Toast the bread. Squeeze the lemon over the mushrooms and pile them on.',
    ],
  },
  {
    slug: 'overnight-oats', name: 'Blueberry overnight oats', minutes: 5, serves: 3, picture: 'blueberries', tint: '#CBE3F6',
    intro: 'Five minutes tonight, three breakfasts sorted.',
    items: [
      { slug: 'rolled-oats', qty: 1, use: '1½ cups' },
      { slug: 'whole-milk', qty: 1, use: '1½ cups' },
      { slug: 'greek-yogurt', qty: 1, use: '¾ cup' },
      { slug: 'blueberries', qty: 1, use: 'the whole box' },
      { slug: 'honey', qty: 1, use: '2 tablespoons', have: true },
    ],
    steps: [
      'Stir the oats, milk, yogurt and honey together and split them between three jars.',
      'Push half the blueberries in and put the rest on top.',
      'Leave in the fridge overnight. They keep for three days.',
    ],
  },
  {
    slug: 'winter-citrus-bowl', name: 'Winter citrus and yogurt', minutes: 10, serves: 4, picture: 'grapefruit', tint: '#FFE39A',
    intro: 'What to do with citrus season besides juice.',
    items: [
      { slug: 'navel-oranges', qty: 1, use: '3, peeled and sliced' },
      { slug: 'grapefruit', qty: 1, use: '2, peeled and sliced' },
      { slug: 'greek-yogurt', qty: 1, use: '2 cups' },
      { slug: 'roasted-almonds', qty: 1, use: 'a handful, chopped' },
      { slug: 'honey', qty: 1, use: '1 tablespoon', have: true },
    ],
    steps: [
      'Cut the peel and white pith off the fruit with a sharp knife, then slice into rounds. Keep the juice.',
      'Spread the yogurt on a plate and lay the fruit over it.',
      'Mix the honey with the saved juice, pour it over, and scatter on the almonds.',
    ],
  },
]
