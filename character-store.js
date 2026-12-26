(() => {
  const WIDTH = 12;
  const HEIGHT = 20;
  const CHARACTERS_KEY = "side-scroller-characters";
  const SELECTED_KEY = "side-scroller-selected-character";
  const DEFAULT_VERSION_KEY = "side-scroller-default-character-version";
  const defaultRows = [
    "....1111....",
    "...122221...",
    "..12222221..",
    "121.12222121",
    "..12122121..",
    "..12222221..",
    "...122221...",
    "....1111....",
    "...333333...",
    "..33344433..",
    "..33454333..",
    "..33454333..",
    "..33454333..",
    "..33454333..",
    "...333333...",
    "...666666...",
    "..666..666..",
    "..666..666..",
    ".777....777.",
    ".777....777.",
  ];
  const defaultPalette = {
    "1": "#173927",
    "2": "#65d66f",
    "3": "#202a38",
    "4": "#f1f1e8",
    "5": "#dc3545",
    "6": "#2865a6",
    "7": "#f2c744",
  };
  const baseAdjectives = [
    "Able", "Adventurous", "Airy", "Amber", "Ancient", "Arctic", "Artful", "Astral",
    "Awake", "Azure", "Bashful", "Bright", "Brisk", "Brave", "Calm", "Careful",
    "Celestial", "Cheerful", "Clever", "Cloudy", "Coastal", "Cosmic", "Cozy", "Crimson",
    "Curious", "Daring", "Dazzling", "Distant", "Dreamy", "Dusty", "Eager", "Electric",
    "Elegant", "Emerald", "Endless", "Fancy", "Fearless", "Ferny", "Fierce", "Fleet",
    "Foggy", "Friendly", "Frosty", "Gentle", "Golden", "Graceful", "Happy", "Hidden",
    "Honest", "Humble", "Icy", "Jolly", "Keen", "Kind", "Lively", "Lucky",
    "Lunar", "Merry", "Misty", "Mossy", "Muddy", "Nimble", "Noble", "Odd",
    "Patient", "Peppy", "Playful", "Polite", "Proud", "Quick", "Quiet", "Radiant",
    "Restless", "Rugged", "Rusty", "Sandy", "Scarlet", "Shiny", "Silent", "Sleepy",
    "Small", "Snappy", "Snowy", "Solar", "Spry", "Steady", "Sunny", "Swift",
    "Tender", "Thrifty", "Tiny", "Velvet", "Wandering", "Warm", "Wavy", "Wise",
    "Witty", "Woodsy", "Young", "Zany",
  ];
  const adjectivePrefixes = [
    "Super", "Ultra", "Mega", "Hyper", "Extra", "Ever", "Moonlit", "Starry", "Bright",
    "Swift", "Soft", "Wild", "Wonder", "Cloud", "Frost", "Sunlit", "Silver", "Merry",
    "Mystic", "Magic",
  ];
  const adjectives = [
    ...new Set([
      ...baseAdjectives,
      ...adjectivePrefixes.flatMap((prefix) =>
        baseAdjectives.map((adjective) => `${prefix}-${adjective}`),
      ),
    ]),
  ];
  const baseNouns = [
    "Acorn", "Albatross", "Alpaca", "Ant", "Apple", "Astronaut", "Badger", "Badminton",
    "Bear", "Bee", "Bicycle", "Birch", "Bluebird", "Book", "Boulder", "Breeze",
    "Bumblebee", "Button", "Cactus", "Candle", "Carpenter", "Castle", "Cat", "Cedar",
    "Chameleon", "Cherry", "Cloud", "Clover", "Comet", "Compass", "Cricket", "Crown",
    "Daisy", "Dancer", "Dolphin", "Dragon", "Drum", "Duck", "Eagle", "Echo",
    "Elm", "Falcon", "Feather", "Ferret", "Fiddle", "Firefly", "Fish", "Fox",
    "Frog", "Galaxy", "Garden", "Gecko", "Giraffe", "Guitar", "Hamster", "Harbor",
    "Hawk", "Heron", "Hickory", "Horizon", "Ibis", "Island", "Jellyfish", "Juniper",
    "Kangaroo", "Kite", "Koala", "Lantern", "Lark", "Lemon", "Lighthouse", "Lion",
    "Lizard", "Maple", "Marble", "Meadow", "Meteor", "Mole", "Moon", "Mountain",
    "Mouse", "Mushroom", "Newt", "Oak", "Ocean", "Otter", "Owl", "Panda",
    "Pencil", "Penguin", "Pine", "Planet", "Porcupine", "Puffin", "Rabbit", "Raccoon",
    "Ranger", "Raven", "River", "Robin", "Robot", "Rocket", "Seahorse", "Shadow",
  ];
  const nounEndings = [
    "ling", "let", "kin", "folk", "stone", "song", "spark", "wing", "heart", "keeper",
    "walker", "smith", "friend", "rider", "seeker", "watcher", "whisper", "star",
    "light", "beacon",
  ];
  const nouns = [
    ...new Set([
      ...baseNouns,
      ...nounEndings.flatMap((ending) => baseNouns.map((noun) => `${noun}${ending}`)),
    ]),
  ];

  function createId() {
    return `character-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function randomName(existingNames = []) {
    const names = new Set(existingNames);
    for (let attempt = 0; attempt < 50; attempt++) {
      const name = `${adjectives[Math.floor(Math.random() * adjectives.length)]} ${
        nouns[Math.floor(Math.random() * nouns.length)]
      }`;
      if (!names.has(name)) return name;
    }
    for (const adjective of adjectives) {
      for (const noun of nouns) {
        const name = `${adjective} ${noun}`;
        if (!names.has(name)) return name;
      }
    }
    throw new Error("All adjective-and-noun name combinations are in use.");
  }

  function makeBlankCharacter(existingNames = []) {
    return {
      id: createId(),
      name: randomName(existingNames),
      pixels: Array(WIDTH * HEIGHT).fill(null),
    };
  }

  function makeDefaultCharacter() {
    return {
      id: "pixel-pal",
      name: "Pixaboo",
      pixels: pixelsFrom(defaultRows, defaultPalette),
    };
  }

  function pixelsFrom(rows, palette) {
    return rows.flatMap((row) => [...row].map((pixel) => (pixel === "." ? null : palette[pixel])));
  }

  function migrateDefaultCharacter(characters) {
    const version = localStorage.getItem(DEFAULT_VERSION_KEY);
    if (version === "7") return;
    const defaultCharacter = makeDefaultCharacter();
    const index = characters.findIndex((character) => character.id === defaultCharacter.id);
    if (index === -1) {
      characters.unshift(defaultCharacter);
    } else if (version === "5" || version === "6") {
      characters[index].name = defaultCharacter.name;
    } else {
      characters[index] = defaultCharacter;
    }
    saveCharacters(characters);
    localStorage.setItem(DEFAULT_VERSION_KEY, "7");
  }

  function isValidCharacter(character) {
    return (
      character &&
      typeof character.id === "string" &&
      typeof character.name === "string" &&
      Array.isArray(character.pixels) &&
      character.pixels.length === WIDTH * HEIGHT &&
      character.pixels.every(
        (pixel) => pixel === null || (typeof pixel === "string" && /^#[\da-f]{6}$/i.test(pixel)),
      )
    );
  }

  function saveCharacters(characters) {
    if (!Array.isArray(characters) || !characters.every(isValidCharacter)) {
      throw new Error("Cannot save invalid character data.");
    }
    localStorage.setItem(CHARACTERS_KEY, JSON.stringify(characters));
  }

  function loadCharacters() {
    const saved = localStorage.getItem(CHARACTERS_KEY);
    const characters = saved === null ? [makeDefaultCharacter()] : JSON.parse(saved);
    if (!Array.isArray(characters) || !characters.length || !characters.every(isValidCharacter)) {
      throw new Error("Saved characters are invalid. Clear the character data to start over.");
    }
    if (saved === null) saveCharacters(characters);
    migrateDefaultCharacter(characters);

    const selectedId = localStorage.getItem(SELECTED_KEY);
    if (!characters.some((character) => character.id === selectedId)) {
      setSelectedId(characters[0].id);
    }
    return characters;
  }

  function setSelectedId(id) {
    localStorage.setItem(SELECTED_KEY, id);
  }

  function getSelectedId() {
    return localStorage.getItem(SELECTED_KEY);
  }

  window.CharacterStore = {
    width: WIDTH,
    height: HEIGHT,
    loadCharacters,
    saveCharacters,
    makeBlankCharacter,
    randomName,
    setSelectedId,
    getSelectedId,
  };
})();
