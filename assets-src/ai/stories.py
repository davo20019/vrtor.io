"""The tiny world the model learns from: short stories made by a program, in about 300 words.

Every story is built from rules (what each animal says, where it lives, which foods are which colour,
what weather needs what), so the model has something true to learn, and so a visitor who swaps a word
("dog" for "cat") can see the answer change. No text is taken from anywhere: the stories are ours.

    python3 stories.py        prints a few
"""
import random

BOYS = ['tom', 'ben', 'sam', 'leo', 'max']
GIRLS = ['mia', 'anna', 'lily', 'zoe', 'emma']
NAMES = BOYS + GIRLS
#        animal: (sound, how it goes home, home)
ANIMALS = {
    'dog': ('woof', 'ran home to its', 'bed'), 'cat': ('meow', 'ran home to its', 'bed'),
    'bird': ('tweet', 'flew home to its', 'nest'), 'bee': ('buzz', 'flew home to its', 'hive'),
    'cow': ('moo', 'went home to its', 'barn'), 'horse': ('neigh', 'ran home to its', 'barn'),
    'pig': ('oink', 'went home to its', 'barn'), 'sheep': ('baa', 'went home to its', 'barn'),
    'bear': ('roar', 'went home to its', 'cave'), 'lion': ('roar', 'went home to its', 'cave'),
    'frog': ('ribbit', 'swam home to its', 'pond'), 'duck': ('quack', 'swam home to its', 'pond'),
    'mouse': ('squeak', 'ran home to its', 'hole'), 'rabbit': (None, 'ran home to its', 'hole'),
    'fish': (None, 'swam home to its', 'pond'),
}
A = list(ANIMALS)
SCARY = ['bear', 'lion']
PETS = ['dog', 'cat', 'bird', 'rabbit', 'mouse', 'fish']
#     food: (colour, taste)
FOODS = {'apple': ('red', 'sweet'), 'strawberry': ('red', 'sweet'), 'tomato': ('red', None), 'banana': ('yellow', 'sweet'),
         'lemon': ('yellow', 'sour'), 'pear': ('green', 'sweet'), 'lime': ('green', 'sour'), 'cookie': ('brown', 'sweet'),
         'egg': ('white', None)}
PLAIN_FOODS = ['cake', 'bread', 'soup', 'cheese']
DRINKS = ['milk', 'water', 'juice']
COLOURS = ['red', 'blue', 'green', 'yellow', 'pink', 'white', 'black', 'brown', 'purple']
TOYS = ['ball', 'kite', 'doll', 'book', 'boat', 'drum', 'bike', 'balloon', 'hat', 'cup']
SIZES = ['big', 'small', 'little', 'old', 'new']
PLACES = ['park', 'garden', 'school', 'beach', 'farm', 'forest', 'river', 'house', 'hill']
#     toy: (what you do with it, past)
PLAY = {'ball': 'kicked', 'kite': 'flew', 'book': 'read', 'bike': 'rode', 'drum': 'hit', 'boat': 'sailed', 'doll': 'hugged', 'hat': 'wore', 'balloon': 'held', 'cup': 'washed'}
PEOPLE = {'king': 'he', 'queen': 'she', 'boy': 'he', 'girl': 'she', 'man': 'he', 'woman': 'she', 'mother': 'she', 'father': 'he', 'brother': 'he', 'sister': 'she'}
JOBS = {'baker': 'made some bread', 'farmer': 'fed the cow', 'teacher': 'read a book', 'doctor': 'helped the sick {p}', 'cook': 'made some soup'}


class R:
    """One random story."""
    def __init__(self, rng):
        self.r = rng
    def c(self, xs):
        return self.r.choice(list(xs))
    def p(self, x):
        return self.r.random() < x
    def person(self):
        n = self.c(NAMES)
        return (n, 'he', 'his', 'him') if n in BOYS else (n, 'she', 'her', 'her')
    def two(self, xs):
        return self.r.sample(list(xs), 2)
    def toycol(self):
        return self.c(COLOURS), self.c(TOYS)

    # ---- the kinds of story
    def lost_animal(self):
        a = self.c(A); col, t = self.toycol(); n, he, his, him = self.person()
        adj = self.c(SIZES[:4]) + ' ' if self.p(.5) else ''
        tc = f'{col} {t}' if self.p(.6) else t
        s = f'the {adj}{a} lost its {tc} . {n} found the {t} and gave it to the {a} .'
        return s + self.c([f' the {a} was happy .', f' now the {a} has the {t} .', f' the {a} said thank you .'])
    def lost_person(self):
        n, he, his, him = self.person(); m = self.c([x for x in NAMES if x != n]); col, t = self.toycol()
        s = f'{n} lost {his} {col} {t} . {he} was sad . '
        return s + self.c([f'{m} found the {t} and gave it to {n} . now {n} is happy .', f'{m} found the {col} {t} . now {n} is happy .'])
    def hungry(self):
        n, he, his, him = self.person()
        if self.p(.65):
            f = self.c(FOODS); col, taste = FOODS[f]
            s = f'{n} was hungry so {he} went to the kitchen and ate a {col} {f} .'
            return s + (f' it was {taste} .' if taste else f' it was good .')
        if self.p(.5):
            f = self.c(PLAIN_FOODS)
            return f'{n} was hungry so {he} went to the kitchen and ate some {f} . it was good .'
        d = self.c(DRINKS)
        return f'{n} was thirsty so {he} went to the kitchen and drank some {d} . it was good .'
    def two_foods(self):
        (f, g) = self.two(FOODS); n, he, his, him = self.person(); m = self.person()
        while m[0] == n: m = self.person()
        return f'{n} had a {FOODS[f][0]} {f} and {m[0]} had a {FOODS[g][0]} {g} . ' + self.c([f'{n} ate {his} {f} .', f'{m[0]} ate {m[2]} {g} .', f'{n} ate the {f} and {m[0]} ate the {g} .'])
    def weather(self):
        n, he, his, him = self.person()
        k = self.c(['rainy', 'snowy', 'sunny', 'windy', 'cold', 'hot'])
        day = self.c(['it was a {k} day', 'it was {k}', 'it was {k} today']).format(k=k)
        go = {'rainy': [f'took an umbrella', 'stayed in the house'], 'snowy': ['put on a warm coat', 'made a man of snow'], 'sunny': ['went to the beach', 'played in the park'],
              'windy': [f'flew {his} kite', f'took {his} kite to the hill'], 'cold': ['put on a warm coat', 'drank some hot soup'], 'hot': ['swam in the river', 'drank some cold water']}[k]
        return f'{day} so {n} {self.c(go)} .' + (f' {he} was happy .' if self.p(.4) else '')
    def sound(self):
        a = self.c([x for x in A if ANIMALS[x][0]]); n, he, his, him = self.person(); snd = ANIMALS[a][0]
        return self.c([f'{n} saw a {a} at the {self.c(PLACES)} . the {a} said {snd} .', f'the {a} saw {n} and said {snd} .',
                       f'{n} heard a loud {snd} . it was a {a} .' if a != 'bear' and a != 'lion' else f'{n} heard a loud {snd} . it was a {a} . {n} was scared .'])
    def home(self):
        a = self.c(A); _, go, h = ANIMALS[a]; adj = self.c(['tired', 'sleepy', 'cold'])
        return self.c([f'the {a} was {adj} so it {go} {h} .', f'at night the {a} {go} {h} .', f'the {a} played in the {self.c(PLACES)} all day . at night it {go} {h} .'])
    def feeling(self):
        n, he, his, him = self.person(); col, t = self.toycol()
        return self.c([f'{n} got a new {t} . {he} was very happy .', f'{n} lost {his} {t} . {he} was very sad .', f'{n} saw a big {self.c(SCARY)} . {he} was very scared .',
                       f'{n} played all day . at night {he} was very tired .', f'{self.c([x for x in NAMES if x != n])} broke the {t} of {n} . {n} was very angry .',
                       f'{n} was sad so {his} {self.c(["mother", "father", "brother", "sister"])} gave {him} a hug . now {he} is happy .',
                       f'{n} was sick so {he} went to the doctor . now {he} is well .'])
    def day(self):
        n, he, his, him = self.person()
        return self.c([f'at night {n} saw the moon and the stars in the sky .', f'in the morning {n} saw the sun in the sky .', f'at night {n} was tired so {he} went to bed .',
                       f'in the morning {n} ate some {self.c(["bread", "cheese"])} and went to school .', f'the sun is hot and the snow is cold .', f'the day is for play and the night is for sleep .'])
    def jobs(self):
        j = self.c(JOBS); p = self.c(['boy', 'girl', 'man', 'woman', 'king', 'queen'])
        return f'the {j} {JOBS[j].format(p=p)} . the {j} was {self.c(["happy", "tired"])} .'
    def royal(self):
        k = self.c(['king', 'queen']); o = 'queen' if k == 'king' else 'king'; he = PEOPLE[k]; his = 'his' if he == 'he' else 'her'
        return self.c([f'the {k} lived in a big castle . {he} wore a gold crown .', f'the king and the queen lived in a big castle .', f'the {k} lost {his} gold crown . the {o} found the crown . the {k} was happy .',
                       f'the king is a man and the queen is a woman .', f'the {k} and the {o} had a {self.c(["boy", "girl"])} .'])
    def family(self):
        p = self.c(['mother', 'father', 'brother', 'sister']); n, he, his, him = self.person(); pe = PEOPLE[p]; gave = self.c(['a cookie', 'some milk', 'a hug', 'some cake', 'an apple'])
        return self.c([f'{n} loved {his} {p} . {pe} gave {him} {gave} .', f'{n} wanted {gave} so {his} {p} gave {him} {gave} .'])
    def two_toys(self):
        n = self.person(); m = self.person()
        while m[0] == n[0]: m = self.person()
        t, u = self.two(TOYS); c, d = self.two(COLOURS)
        s = f'{n[0]} had a {c} {t} and {m[0]} had a {d} {u} . '
        return s + self.c([f'{n[0]} {PLAY[t]} {n[2]} {c} {t} .', f'{m[0]} {PLAY[u]} {m[2]} {d} {u} .', f'{m[0]} {PLAY[u]} the {u} .', f'{n[0]} {PLAY[t]} the {t} .'])
    def give(self):
        n = self.person(); m = self.person()
        while m[0] == n[0]: m = self.person()
        col, t = self.toycol()
        return f'{n[0]} had a {col} {t} . {n[1]} gave the {t} to {m[0]} . now {m[0]} has the {col} {t} .'
    def paint(self):
        n, he, his, him = self.person(); c = self.c(COLOURS); w = self.c(['house', 'boat', 'bike', 'door', 'barn', 'kite'])
        return f'{n} painted the {w} {c} . now the {w} is {c} .'
    def two_animals(self):
        a, b = self.two(A); s, t = self.two(['big', 'small', 'old', 'fast', 'slow'])
        return f'the {a} and the {b} played in the {self.c(PLACES)} . the {a} was {s} and the {b} was {t} .' + self.c(['', f' the {s} {a} was happy .', f' the {t} {b} was happy .'])
    def chase(self):
        a, b = self.two(A)
        v = self.c(['saw', 'ran to', 'looked at', 'played with'])
        return f'the {a} {v} the {b} .' + self.c([f' the {b} saw the {a} and ran .', f' the {b} was scared of the {a} .', f' the {a} and the {b} are friends .'])
    def go(self):
        n, he, his, him = self.person(); pl = self.c(PLACES); m = self.c([x for x in NAMES if x != n])
        see = self.c(A)
        return self.c([f'{n} and {m} went to the {pl} . they saw a {self.c(SIZES)} {see} .', f'{n} went to the {pl} with {his} {self.c(PETS)} .', f'{n} and {m} are friends . they play in the {pl} .'])
    def said(self):
        n, he, his, him = self.person(); m = self.c([x for x in NAMES if x != n]); t = self.c(TOYS)
        return f'{n} gave a {t} to {m} . {m} said thank you .'

    KINDS = [('lost_animal', 5), ('lost_person', 3), ('hungry', 4), ('two_foods', 2), ('weather', 4), ('sound', 4), ('home', 3), ('feeling', 4), ('day', 2), ('jobs', 2), ('royal', 2),
             ('family', 3), ('two_toys', 3), ('give', 3), ('paint', 2), ('two_animals', 3), ('chase', 2), ('go', 3), ('said', 1)]

    def story(self, words=40):
        out = []
        while len(out) < words:
            out += getattr(self, self.r.choices([k for k, _ in self.KINDS], [w for _, w in self.KINDS])[0])().split()
        return out[:words]


if __name__ == '__main__':
    rng = random.Random(1)
    for _ in range(12):
        print(' '.join(R(rng).story()))
    v = set()
    for _ in range(20000):
        v |= set(R(rng).story())
    print(len(v), sorted(v))
