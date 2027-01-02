# Personas

**English** · [Deutsch](personas.de.md)

Every issue and every feature of DomusVigil starts from one of these personas: who needs it, in which situation. They are made up; any likeness to real people is chance. Each persona has a label `persona:<key>` (`.github/labels.yml`) and an entry in the issue forms (`.github/ISSUE_TEMPLATE/`).

Sam, Lea, the AI assistant and Dana appear in [CustosHome](https://github.com/motom001/custoshome/blob/main/docs/personas.md) too. This page says what they need from DomusVigil. Sam is the main persona: when wishes collide, Sam's come first.

## Usual use

How much DomusVigil watches and who uses it, so that everybody builds and checks for the same size. With the large case it still answers within about a second on an ordinary home server.

|                                                      | Ordinary | Large |
| ---------------------------------------------------- | -------- | ----- |
| Entries CustosHome names (containers, devices, apps) | 40       | 250   |
| Values with a limit or a normal state                | 60       | 600   |
| People with an account                               | 3        | 8     |
| Open at the same time                                | 2        | 5     |

## Sam, who runs the home · `persona:sam`

Sam looks after a small server with containers, the network and Home Assistant on the side, and runs a few self-made apps as well. Sam opens DomusVigil when something seems wrong, and once in a while to see what is out of date. Sam is the admin and chooses in the Workbench what is watched.

- **Wants** to learn of a fault before anyone asks, and to see which services have a newer version.
- **Needs** one message with the cause instead of ten with its effects, a next step for each message, and a way to say what is stopped on purpose. Updates start only when Sam presses the button.
- **Worries about** false alarms that teach people to ignore messages, and about one more system with full access to the home.
- **In Sam's words:** "Wake me only when I really have to do something."

## Lea, who lives there too · `persona:lea`

The Wi-Fi hangs or the light does not react, and Sam is not there. Lea looks at DomusVigil on her phone. She has her own account, which shows the work area ("Lage" in German) but not the Workbench.

- **Wants** to know in one sentence whether the home is the cause and whether Sam knows already.
- **Needs** plain words, and steps she can take without knowing the technology.
- **Worries about** technical terms, and about breaking something.
- **In Lea's words:** "Is it the internet or my phone?"

## The AI assistant · `persona:assistant`

Sam is out and asks an assistant such as Claude: "Is everything all right at home?" The assistant reaches the home through CustosHome and answers for the person who asks.

- **Wants** one finished answer about the whole home instead of many single questions.
- **Needs** states with their reason and time, and a clear "unknown" for what could not be checked.
- **Worries about** old data that looks current.
- **In the assistant's words:** "Tell me when you last looked, so that I do not promise too much."

## Dana, the developer · `persona:dana`

Dana builds and maintains DomusVigil on the packages of [basis-app](https://github.com/motom001/basis-app). What a system knows about itself comes from the packages of CustosHome; DomusVigil has none of its own.

- **Wants** to work on what is special about DomusVigil, not on sign-in and settings pages.
- **Needs** fast checks, small pull requests and a made-up home to test with, faults included.
- **Worries about** checks that break with every change of a text, and about real names or addresses in the public repository.
- **In Dana's words:** "I want to see a broken home without breaking mine."
