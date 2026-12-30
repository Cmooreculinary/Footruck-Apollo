// Day One practice: what can go wrong on a first day, and what each choice leads to.
// Each choice says what happens next. "best" is the move to practice, "ok" helps but leaves a problem, "risky" can hurt someone or your business.
// Sources: FDA Food Code (cold holding 3-501.16, cooling 3-501.14, hand sinks 2-301.15 and 2-301.16, returned food 3-306.14, water loss 8-404.11, allergens 2-103.11),
// FDA cooling sheet fda.gov/media/181882, CDC cdc.gov/staph-food-poisoning, propane.com "If you smell gas", OSHA restaurant fire hazards (Class K, hood system first),
// NFPA Food Truck Safety fact sheet (refueling), US DOL fact sheets 2 and 15 (tips and cash shortages).
// Scenario ids are saved with people's answers. Never reuse or renumber one.

export const DAY_STAGES = [
  { id: "before", name: "Before you open", scenarios: [3, 4, 5] },
  { id: "rush", name: "The rush", scenarios: [1, 6, 2, 7, 8, 9] },
  { id: "close", name: "Closing", scenarios: [10, 11] },
];

export const DAY_SCENARIOS = {
  3: {
    title: "The fridge reads 48°F",
    setup: "It is 9 in the morning. The fridge thermometer reads 48°F. Raw chicken, cheese and cut tomatoes are inside. You do not know how long it has been warm.",
    choices: [
      { id: "A", text: "Cook the chicken extra well. Heat kills germs.", result: "risky", outcome: "Some germs leave a poison behind that cooking does not destroy. The chicken can look and smell fine and still make people sick." },
      { id: "B", text: "Turn the fridge down and use the food once it is cold again.", result: "risky", outcome: "Getting it cold again does not undo the hours it spent warm." },
      { id: "C", text: "Throw out the food that has to stay cold, then find out why the fridge warmed up.", result: "best", outcome: "Cold food has to stay at 41°F or below. When you cannot tell how long it was warm, it goes. That costs you today's chicken, not your permit." },
      { id: "D", text: "Smell and taste a little of each.", result: "risky", outcome: "Food that makes people sick often smells and tastes normal. You would be the first one ill." },
    ],
    lesson: "Check and write down fridge temperatures every morning, before you load anything.",
  },
  4: {
    title: "You smell gas",
    setup: "You unlock the truck and smell propane inside. One of your crew is about to climb in.",
    choices: [
      { id: "A", text: "Light a burner to see if the gas is working.", result: "risky", outcome: "One flame or spark can set off gas that has built up inside the truck." },
      { id: "B", text: "Switch on the exhaust fan and start prep while it clears.", result: "risky", outcome: "Any switch can make a spark. Do not touch lights, fans or the generator." },
      { id: "C", text: "Keep everyone out, close the tank valve if it is safe to reach, get well away, then call your propane company or 911.", result: "best", outcome: "No flames, no switches, everyone away. Nobody goes back in until your propane company or the fire department says it is safe." },
      { id: "D", text: "Go in and look for the leak yourself.", result: "risky", outcome: "Leaks are checked with the gas off and the air clear, by someone who knows how. Not by walking into the smell." },
    ],
    lesson: "Show every crew member where the tank valve is and how it closes. Do it before opening day.",
  },
  5: {
    title: "The hand sink runs dry",
    setup: "Twenty minutes before you open, the hand sink stops running. The other sink still has a little water.",
    choices: [
      { id: "A", text: "Use hand sanitizer and gloves until the end of the day.", result: "risky", outcome: "Sanitizer and gloves come after washing. They do not take its place." },
      { id: "B", text: "Wash hands in the three-compartment sink.", result: "risky", outcome: "That sink is for dishes. Health rules say hands are washed only in the hand sink." },
      { id: "C", text: "Do not open yet. Check the pump switch, the fuse and the tank, and get water running first.", result: "best", outcome: "Opening late costs you a few plates. Serving with no way to wash hands can get you closed." },
      { id: "D", text: "Open, and have the crew skip washing until the first quiet moment.", result: "risky", outcome: "Unwashed hands are one of the main ways food makes people sick." },
    ],
    lesson: "Fill the fresh water tank and run both sinks as the first job of every day.",
  },
  1: {
    title: "The line is 20 people deep",
    setup: "It is half past twelve. Twenty people are waiting, tickets are taking 25 minutes, and new people keep joining.",
    choices: [
      { id: "A", text: "Stop taking orders until the kitchen catches up.", result: "ok", outcome: "The kitchen catches up, but people see a closed window and walk away." },
      { id: "B", text: "Cut the menu to your three fastest dishes and tell the line how long the wait is.", result: "best", outcome: "Fewer kinds of tickets move faster, and people wait more calmly when they know how long it takes." },
      { id: "C", text: "Send someone out with samples.", result: "ok", outcome: "People are happier, but the kitchen lost a pair of hands and the tickets keep piling up." },
      { id: "D", text: "Call your backup person in.", result: "ok", outcome: "Good move if they are close. It does not help the tickets you have right now, so cut the menu as well." },
    ],
    lesson: "Decide today which three dishes stay on when it gets crazy, and have a short menu board ready.",
  },
  6: {
    title: "\"Does this have nuts?\"",
    setup: "A guest says she has a nut allergy and asks about the sauce. You did not make the sauce and you are not sure.",
    choices: [
      { id: "A", text: "\"I don't think so.\"", result: "risky", outcome: "A guess can put her in the hospital." },
      { id: "B", text: "\"I'm not sure, let me check.\" Read the label and the recipe. If you still cannot be sure, tell her so.", result: "best", outcome: "She can decide with the truth. An honest \"I can't promise that\" is safer than a sale." },
      { id: "C", text: "Scrape the sauce off a plate that is already made.", result: "risky", outcome: "Traces stay behind, and traces are enough. An allergy plate starts fresh, with clean hands and tools." },
    ],
    lesson: "Keep a list of what is in every dish at the window. The nine big allergens: milk, eggs, fish, shellfish, tree nuts, peanuts, wheat, soy and sesame.",
  },
  2: {
    title: "\"My food is cold\"",
    setup: "A guest comes back to the window. His plate is cold and he is annoyed. The line is watching.",
    choices: [
      { id: "A", text: "Say sorry and remake it now, first in line.", result: "best", outcome: "He gets a hot plate in a few minutes, and everyone in line sees how you treat people." },
      { id: "B", text: "Give him his money back.", result: "ok", outcome: "Fair, but he leaves hungry. Offer it if he does not want to wait." },
      { id: "C", text: "Explain that it is the lunch rush.", result: "risky", outcome: "True, and it does not help him. Now the line has heard it too." },
      { id: "D", text: "Heat the same plate up and hand it back.", result: "risky", outcome: "Food a guest has already had does not go back into the kitchen." },
    ],
    lesson: "Decide who may remake or refund without asking you, and up to how much.",
  },
  7: {
    title: "Fire in the fryer",
    setup: "Flames jump up from the fryer in the middle of the rush.",
    choices: [
      { id: "A", text: "Throw water on it.", result: "risky", outcome: "Water turns to steam in hot oil and throws burning grease everywhere. Never use water." },
      { id: "B", text: "Pull the handle for the hood's fire system, get everyone out and call 911.", result: "best", outcome: "The hood system puts out the fire and shuts off the gas. The Class K extinguisher is the backup, after the hood system." },
      { id: "C", text: "Carry the fryer or the pan outside.", result: "risky", outcome: "Never move burning oil. A spill burns people and spreads the fire." },
      { id: "D", text: "Grab the Class K extinguisher first.", result: "ok", outcome: "Right extinguisher, wrong order. Pull the hood system first: it also cuts the gas." },
    ],
    lesson: "Have every crew member point to the pull handle, the extinguisher and the way out.",
  },
  8: {
    title: "The card reader dies",
    setup: "The card reader stops working with twelve people waiting. Most of them have no cash.",
    choices: [
      { id: "A", text: "Take cash only and put up a sign.", result: "ok", outcome: "It keeps the window open, but everyone without cash leaves." },
      { id: "B", text: "Switch to your backup, such as a second phone or the reader's offline mode, and tell the line what is going on.", result: "best", outcome: "You keep selling. Know how your offline mode works first: if a card is declined later, that loss is usually yours." },
      { id: "C", text: "Write down card numbers to charge later.", result: "risky", outcome: "Never write down card numbers. If the paper goes missing, you are responsible." },
    ],
    lesson: "Test your backup way to take cards before opening day, and carry a spare battery.",
  },
  9: {
    title: "The generator is almost out of gas",
    setup: "The fuel light comes on in the middle of lunch. You brought a can of gas.",
    choices: [
      { id: "A", text: "Top it up while it runs. It only takes a minute.", result: "risky", outcome: "Gas on a hot running engine is how trucks burn down." },
      { id: "B", text: "Tell the line you need a short break, shut it off, let it cool, then fill it outside, away from people.", result: "best", outcome: "Off and cool first, then fuel. Ten slow minutes beat a fire." },
      { id: "C", text: "Bring it in under the awning so it is easier to reach.", result: "risky", outcome: "Its exhaust holds carbon monoxide. You cannot smell it, and it can kill. Keep the exhaust well away from the truck and people." },
    ],
    lesson: "Fill the generator before you open, and know how many hours a full tank lasts. Many fire rules allow refueling only while you are closed. Keep spare gas in a proper can, outside the kitchen and away from flames.",
  },
  10: {
    title: "Half a pot of chili is left",
    setup: "You are closing. Half a big pot of hot chili is left, and you want to sell it tomorrow.",
    choices: [
      { id: "A", text: "Put the lid on and put the whole pot in the fridge.", result: "risky", outcome: "A deep pot stays warm in the middle for hours, right where germs grow, and it warms up the rest of the fridge." },
      { id: "B", text: "Leave it out overnight to cool.", result: "risky", outcome: "By morning it has to be thrown away." },
      { id: "C", text: "Split it into shallow pans, cool it in ice, and check it with a thermometer.", result: "best", outcome: "From 135°F down to 70°F within 2 hours, then to 41°F within 4 more. Label it with the date." },
      { id: "D", text: "Throw it out.", result: "ok", outcome: "Safe, but you paid for that chili. Cook a smaller last batch next time." },
    ],
    lesson: "Keep shallow pans, ice and a thermometer in the truck for closing time.",
  },
  11: {
    title: "The drawer is $40 short",
    setup: "You count the cash at closing. It is $40 less than the sales report says it should be.",
    choices: [
      { id: "A", text: "Take the $40 out of the tip jar.", result: "risky", outcome: "Tips belong to the crew. Federal law does not let an owner keep them, whatever the reason." },
      { id: "B", text: "Count again with a second person, write it down, and compare it with the sales report.", result: "best", outcome: "Most gaps are a wrong count or a sale rung up wrong. A written record shows you when it keeps happening." },
      { id: "C", text: "Put in your own $40 and say nothing.", result: "ok", outcome: "The drawer matches, but nobody learns why, and it can happen again." },
      { id: "D", text: "Take it out of the pay of whoever ran the window.", result: "risky", outcome: "Pay rules limit this. It can break federal law, and your state may be stricter. Find the mistake first." },
    ],
    lesson: "Start every day with the same amount in the drawer, and have two people count it at night.",
  },
};

export const DAY_ORDER = DAY_STAGES.flatMap((stage) => stage.scenarios);

export const RESULTS = { best: "Best move", ok: "Helps, but leaves a problem", risky: "Risky" };

export const choiceOf = (scenarioId, choiceId) => DAY_SCENARIOS[scenarioId]?.choices.find((choice) => choice.id === choiceId);

/**
 * Saved records as { scenarioId: first answer }. A record whose mark no longer matches its letter
 * was answered on an older wording of the question, so it is left out and can be answered again.
 */
export const savedAnswers = (records) => Object.fromEntries(records
  .filter((record) => {
    const choice = choiceOf(record.scenario_id, record.selected_answer);
    return choice && (choice.result === "best") === record.is_correct;
  })
  .map((record) => [record.scenario_id, record.selected_answer]));

export const tally = (answers) => {
  const answered = DAY_ORDER.filter((id) => answers[id]);
  return {
    total: DAY_ORDER.length,
    answered: answered.length,
    best: answered.filter((id) => choiceOf(id, answers[id]).result === "best").length,
    again: answered.filter((id) => choiceOf(id, answers[id]).result !== "best"),
    left: DAY_ORDER.filter((id) => !answers[id]),
  };
};
