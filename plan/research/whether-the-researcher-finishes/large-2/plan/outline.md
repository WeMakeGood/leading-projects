# Cold store orders: outline

## 1. Introduction and goals
A growers' cooperative has cold stores on six farms and a small office. Each store records the fruit that comes in and goes out, the office sees what every store holds, and the office and stores send each other orders to move fruit. About forty small growers rely on the stores, and the cooperative exists so their fruit gets sold before it spoils.

### Who it serves
- Person at a store (one per store): records fruit, and sends and carries out move orders.
- People in the office (two): see what every store holds, and send move orders.
- The cooperative and its growers: fruit sold before it spoils.

### What any product needs
- Security: not asked yet.
- Privacy: not asked yet.
- Load: seven sites and eight users; how many move orders isn't asked yet.
- Accessibility: not asked yet.
- Backup and recovery: not asked yet.
- Releasing it and putting back a bad release: not asked yet.
- Knowing it is broken: not asked yet. There is nobody technical at a site.
- Helping someone who is stuck: not asked yet.

### Quality goals
- A move order is never lost.
- A move order is never carried out twice.

## 2. Constraints
- Each site has a small Linux computer we can install on, behind a mobile router.
- Every site is on a mobile link that drops, sometimes for a day or more.
- The cooperative doesn't mind what it is built with.

## 3. Context and scope
Inside: fruit records at the stores, what the office sees, and move orders. Outside: physically moving fruit.

## 4. Solution strategy
Undecided.

## 5. Building block view
Undecided.

## 6. Runtime view
Undecided.

## 7. Deployment view
One small Linux computer at each of the seven sites, behind a mobile router. The rest is undecided.

## 8. Crosscutting concepts
- Working while the link is down: everything a site does works the same whether the link is up or down.

## 9. Architecture decisions
[The decided questions](questions/decided/)

## 10. Quality requirements
- A move order sent while the link is down goes through when it returns, even days later and after a restart.
- However often it is sent, it shows as one order and can be marked carried out only once.

## 11. Risks and technical debt
- Software can't stop a person physically loading the same pallet twice.

## 12. Glossary
| Term | Meaning |
| --- | --- |
| Move order | An order from the office or a store to move fruit between stores |
| Carried out | Marked, once, as done |

## Left over
Nothing.
